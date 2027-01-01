# ADR 0001: Persistencia Local en JSON con Directorio Controlado por el Usuario

## Estado
Aceptado

## Contexto
QuestLog es una aplicación de productividad académica local-first para Windows. El usuario debe tener control absoluto sobre el lugar físico donde residen sus datos (incluso en unidades secundarias o externas) sin depender de servidores externos ni ocultar la base de datos en `%LOCALAPPDATA%`.

## Decisión
- Almacenar únicamente la ruta de configuración en `%LOCALAPPDATA%\QuestLog\questlog.config.json`.
- Guardar todas las entidades de dominio en archivos JSON independientes dentro de `<DirectorioElegido>\database\`.
- Implementar escrituras atómicas (archivo temporal + `fsync` + `rename`) protegidas por una cola serializada por archivo.
- Ante un directorio ausente o desconectado, entrar en estado `MISSING_DIRECTORY` y presentar una pantalla de recuperación en lugar de crear una base de datos vacía.
- Realizar migraciones de directorio con respaldo previo, verificación SHA-256 de cada archivo copiado y conservación del directorio original.

## Consecuencias
- Alta portabilidad y transparencia: los datos son legibles, respaldables y migrables sin herramientas propietarias.
- Cero riesgo de sobrescritura silenciosa al desconectar una unidad externa.
