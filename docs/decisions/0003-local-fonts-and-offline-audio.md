# ADR 0003: Tipografía Local Empaquetada y Audio Sintetizado Offline

## Estado
Aceptado

## Contexto
QuestLog requiere exactamente las fuentes `Tomorrow`, `Silkscreen`, `Manrope` y `Mr Dafoe`, así como 7 efectos de sonido pixel-art, funcionando 100% offline sin peticiones a Google Fonts ni CDNs externos en tiempo de ejecución.

## Decisión
- Empaquetar las cuatro familias tipográficas localmente mediante `@fontsource/tomorrow`, `@fontsource/silkscreen`, `@fontsource/manrope` y `@fontsource/mr-dafoe`, importadas en `apps/frontend/src/app/layout.tsx`.
- Generar los 7 efectos de sonido chiptune/pixel-art mediante Web Audio API en `apps/frontend/src/lib/sounds.ts`.

## Consecuencias
- Cero peticiones de red externas en tiempo de ejecución.
- Rendimiento instantáneo y cumplimiento estricto de la identidad visual y sonora solicitada.
