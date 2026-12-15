# Verificación fallida del ZIP portable NODRIA v71
**Fecha:** 14 de diciembre de 2026

**Artefacto:** `NODRIA-Portable-LAN-20261214-v71.zip`

**Tamaño:** 195.220.467 bytes

**SHA-256:** `54529ac70a747cf315f155efd69839880c6125e328b73815b506ac3f1a20628b`
## Resultado
La suite se ejecutó sobre la extracción aislada del ZIP exacto y terminó con código 1. Aplicó las 36 migraciones, confirmó RLS en 43 tablas y pasó las comprobaciones SQL, autenticación, permisos, aislamiento de cuentas, archivos, preferencias, carrito compartido, checkout concurrente e idempotente, persistencia y seed. Falló en el chequeo del diagnóstico LAN.
## Causa raíz y corrección
En Windows sin un perfil de red disponible, `Get-NodriaFirewallRuleAssessment` recibía explícitamente `$null` para el parámetro opcional `TargetProfile`, que tiene `ValidateSet`. PowerShell rechazó ese argumento antes de completar el diagnóstico. El script ahora omite el parámetro cuando Windows no proporciona un perfil y el módulo representa el perfil como desconocido. v71 conserva el fallo como evidencia histórica; la corrección está en las revisiones posteriores.
## Límites
v71 no se acepta como entregable validado. La prueba no modificó reglas de firewall; el fallo no acredita ni refuta conectividad desde un dispositivo físico. El sandbox fallido se conservó para diagnóstico.
