# 75 Days Challenge — Documentación del sistema

> **Nota:** Esta carpeta (`docs/`) contiene referencias técnicas e históricas del proyecto (incluyendo documentos reconstruidos el **2026-11-11** sobre la etapa previa de microservicios). Para la arquitectura vigente (monolito Next.js en Vercel + Neon Postgres + Cloudflare Worker `exercise-api`), consultá el [README principal](../README.md).

## Cómo leer este árbol

Los documentos históricos reconstruidos declaran su nivel de confianza:

| Nivel | Significado |
|---|---|
| **Medido** | Verificado ejecutando el sistema (respuesta HTTP, consulta SQL, log) |
| **Leído** | Verificado leyendo el código en ese punto del historial |
| **Inferido** | Deducido del código o del historial, sin prueba directa |

## Índice

| Documento | Qué contiene |
|---|---|
| [overview.md](overview.md) | Límites del sistema, mapa de dependencias y topología (histórico) |
| [frontend.md](frontend.md) | App Next.js: páginas, estado y flujos |
| [api-reference.md](api-reference.md) | Referencia de endpoints, auth, body y respuestas |
| [data-model.md](data-model.md) | Qué se guarda, quién lo posee, ciclo de vida y rarezas |
| [config-reference.md](config-reference.md) | Variables de entorno y quién las lee |
| [integrations.md](integrations.md) | Integraciones externas y notas históricas |
| [processes.md](processes.md) | Procesos de negocio end-to-end |
| [membership-plans-and-hydration.md](membership-plans-and-hydration.md) | Sistema de membresías (`basico`/`pro`/`elite`) e hidratación detallada |
| [history.md](history.md) | Qué muestra `git log` |
| [findings.md](findings.md) | Defectos sospechados, con `archivo:línea` |
| [coverage.md](coverage.md) | Cobertura de la documentación reconstruida |
| [unknowns.md](unknowns.md) | Lo que no se pudo determinar en la auditoría inicial |
| [PLAN.md](PLAN.md) | Plan de recuperación (fases 2–6) |
| [design/squad-mobile-redesign.md](design/squad-mobile-redesign.md) | `/squad`: auditoría anti-slop + mobile-native, dirección aprobada y plan por fases |
| [cambios-squad-redesign-mobile.md](cambios-squad-redesign-mobile.md) | Registro de implementación del rediseño mobile-first de `/squad` (archivo por archivo) |
| [design/profile-redesign-proposals.md](design/profile-redesign-proposals.md) | Perfil: tres direcciones de diseño |
| [../design-system/75-days-challenge/](../design-system/75-days-challenge/) | `MASTER.md` + overrides por página (`pages/`) |
| [adr/](adr/) | Decisiones de arquitectura registradas |
| [../GLOSSARY.md](../GLOSSARY.md) | Glosario del dominio |
