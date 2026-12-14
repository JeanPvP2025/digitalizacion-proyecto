import fs from 'node:fs';

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const EXTENDED_TIMESTAMP = 0x5455;
const NTFS_TIMESTAMP = 0x000a;
const ZIP64_MAX = 0xffffffff;
const DOS_MINIMUM_DATE = 0x0021; // 1980-01-01
const WINDOWS_EPOCH_DELTA_SECONDS = 11_644_473_600n;
const WINDOWS_TICKS_PER_SECOND = 10_000_000n;

function readExactly(descriptor, position, length) {
  const buffer = Buffer.alloc(length);
  const bytesRead = fs.readSync(descriptor, buffer, 0, length, position);
  if (bytesRead !== length) throw new Error('ZIP ended while reading a header.');
  return buffer;
}

function writeExactly(descriptor, position, buffer) {
  const bytesWritten = fs.writeSync(descriptor, buffer, 0, buffer.length, position);
  if (bytesWritten !== buffer.length) throw new Error('Could not write normalized ZIP metadata.');
}

function normalizeExtraFields(descriptor, start, length, fixedEpochSeconds, fileSize) {
  const end = start + length;
  let position = start;
  let fieldsSeen = 0;
  const fixedWindowsTime = (BigInt(fixedEpochSeconds) + WINDOWS_EPOCH_DELTA_SECONDS) * WINDOWS_TICKS_PER_SECOND;

  while (position < end) {
    if (position + 4 > end) throw new Error('Malformed ZIP extra field header.');
    const header = readExactly(descriptor, position, 4);
    const identifier = header.readUInt16LE(0);
    const payloadLength = header.readUInt16LE(2);
    const payloadStart = position + 4;
    const payloadEnd = payloadStart + payloadLength;
    if (payloadEnd > end) throw new Error('Malformed ZIP extra field length.');

    if (identifier === EXTENDED_TIMESTAMP) {
      if (payloadLength < 1) throw new Error('Malformed ZIP extended timestamp field.');
      const flags = readExactly(descriptor, payloadStart, 1)[0];
      let timestampOffset = payloadStart + 1;
      for (const bit of [1, 2, 4]) {
        if ((flags & bit) === 0) continue;
        if (timestampOffset + 4 > payloadEnd) throw new Error('Truncated ZIP extended timestamp value.');
        const fixed = Buffer.alloc(4);
        fixed.writeUInt32LE(fixedEpochSeconds, 0);
        writeExactly(descriptor, timestampOffset, fixed);
        timestampOffset += 4;
      }
      fieldsSeen += 1;
    } else if (identifier === NTFS_TIMESTAMP) {
      if (payloadLength < 4) throw new Error('Malformed ZIP NTFS timestamp field.');
      let tagPosition = payloadStart + 4; // reserved bytes
      while (tagPosition < payloadEnd) {
        if (tagPosition + 4 > payloadEnd) throw new Error('Malformed ZIP NTFS timestamp tag.');
        const tag = readExactly(descriptor, tagPosition, 4);
        const tagId = tag.readUInt16LE(0);
        const tagLength = tag.readUInt16LE(2);
        const tagPayload = tagPosition + 4;
        if (tagPayload + tagLength > payloadEnd) throw new Error('Malformed ZIP NTFS timestamp tag length.');
        if (tagId === 0x0001) {
          if (tagLength < 24) throw new Error('Truncated ZIP NTFS timestamp values.');
          for (let index = 0; index < 3; index += 1) {
            const fixed = Buffer.alloc(8);
            fixed.writeBigUInt64LE(fixedWindowsTime, 0);
            writeExactly(descriptor, tagPayload + index * 8, fixed);
          }
          fieldsSeen += 1;
        }
        tagPosition = tagPayload + tagLength;
      }
    }
    position = payloadEnd;
  }

  if (position !== end) throw new Error('ZIP extra fields did not end at the declared boundary.');
  if (end > fileSize) throw new Error('ZIP extra field extends beyond the archive.');
  return fieldsSeen;
}

function normalizeDosTimestamp(descriptor, position) {
  const fixed = Buffer.alloc(4);
  fixed.writeUInt16LE(0, 0);
  fixed.writeUInt16LE(DOS_MINIMUM_DATE, 2);
  writeExactly(descriptor, position, fixed);
}

function findEndOfCentralDirectory(descriptor, fileSize) {
  const maxTail = 22 + 0xffff;
  const tailLength = Math.min(fileSize, maxTail);
  const tailStart = fileSize - tailLength;
  const tail = readExactly(descriptor, tailStart, tailLength);
  for (let offset = tailLength - 22; offset >= 0; offset -= 1) {
    if (tail.readUInt32LE(offset) !== END_OF_CENTRAL_DIRECTORY) continue;
    const commentLength = tail.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === tailLength) return tailStart + offset;
  }
  throw new Error('ZIP end-of-central-directory record was not found.');
}

export function normalizeZipTimestamps(zipPath, fixedEpochSeconds = 315_532_800) {
  if (!Number.isInteger(fixedEpochSeconds) || fixedEpochSeconds < 0 || fixedEpochSeconds > 0xffffffff) {
    throw new Error('The fixed ZIP timestamp must fit an unsigned 32-bit Unix timestamp.');
  }

  const descriptor = fs.openSync(zipPath, 'r+');
  try {
    const fileSize = fs.fstatSync(descriptor).size;
    const endOffset = findEndOfCentralDirectory(descriptor, fileSize);
    const endRecord = readExactly(descriptor, endOffset, 22);
    const diskNumber = endRecord.readUInt16LE(4);
    const centralDisk = endRecord.readUInt16LE(6);
    const entriesOnDisk = endRecord.readUInt16LE(8);
    const entryCount = endRecord.readUInt16LE(10);
    const centralSize = endRecord.readUInt32LE(12);
    const centralOffset = endRecord.readUInt32LE(16);
    if (diskNumber !== 0 || centralDisk !== 0 || entriesOnDisk !== entryCount
        || entryCount === 0xffff || centralSize === ZIP64_MAX || centralOffset === ZIP64_MAX) {
      throw new Error('Multi-disk and ZIP64 archives are not supported by the timestamp normalizer.');
    }
    if (centralOffset + centralSize > endOffset) throw new Error('ZIP central directory bounds are invalid.');

    let position = centralOffset;
    let timestampFields = 0;
    for (let index = 0; index < entryCount; index += 1) {
      const central = readExactly(descriptor, position, 46);
      if (central.readUInt32LE(0) !== CENTRAL_DIRECTORY_ENTRY) throw new Error('Malformed ZIP central directory entry.');
      const nameLength = central.readUInt16LE(28);
      const extraLength = central.readUInt16LE(30);
      const commentLength = central.readUInt16LE(32);
      const localOffset = central.readUInt32LE(42);
      if (localOffset === ZIP64_MAX) throw new Error('ZIP64 local header offsets are not supported.');
      const centralExtraStart = position + 46 + nameLength;
      const nextCentral = centralExtraStart + extraLength + commentLength;
      if (nextCentral > centralOffset + centralSize) throw new Error('ZIP central directory entry exceeds its bounds.');

      const local = readExactly(descriptor, localOffset, 30);
      if (local.readUInt32LE(0) !== LOCAL_FILE_HEADER) throw new Error('ZIP local file header is invalid.');
      const localNameLength = local.readUInt16LE(26);
      const localExtraLength = local.readUInt16LE(28);
      const localExtraStart = localOffset + 30 + localNameLength;

      normalizeDosTimestamp(descriptor, position + 12);
      normalizeDosTimestamp(descriptor, localOffset + 10);
      timestampFields += normalizeExtraFields(descriptor, centralExtraStart, extraLength, fixedEpochSeconds, fileSize);
      timestampFields += normalizeExtraFields(descriptor, localExtraStart, localExtraLength, fixedEpochSeconds, fileSize);
      position = nextCentral;
    }
    if (position !== centralOffset + centralSize) throw new Error('ZIP central directory entry count or size is inconsistent.');
    fs.fsyncSync(descriptor);
    return { entryCount, timestampFields };
  } finally {
    fs.closeSync(descriptor);
  }
}
