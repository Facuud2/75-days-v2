---
version: 1
slug: "apps-frontend-app-calendar-page-tsx"
primary_target: "apps/frontend/app/calendar/page.tsx"
related_targets: ["apps/frontend/components/calendar/MonthCalendarCard.tsx","apps/frontend/components/calendar/SelectedDayPanel.tsx","apps/frontend/components/calendar/ChallengeOverviewGrid.tsx","apps/frontend/components/calendar/DayCell.tsx"]
---

# Surface Brief: /calendar

- **Scope:** `apps/frontend/app/calendar/page.tsx`, `apps/frontend/components/calendar/MonthCalendarCard.tsx`, `apps/frontend/components/calendar/SelectedDayPanel.tsx`, `apps/frontend/components/calendar/ChallengeOverviewGrid.tsx`, `apps/frontend/components/calendar/DayCell.tsx`.
- **Mode:** `operate`
- **Audience & Job:** Personas en el reto 75 Days Challenge que abren `/calendar` desde móvil (390px+) o escritorio para leer su constancia mensual sin fatiga ni scroll y escanear el estado completo de cualquier día en un segundo (solo lectura).
- **Constraints:** Preservar modo oscuro y modo claro, respetar las paletas configurables por el usuario (`--accent-fill`, `--accent-text`, `--on-accent`, `--surface-*`), español con voseo rioplatense, manteniendo `AppLayout`, `PeriodComplianceSummary` y `DevDatasetPicker`.

## Direction contract

- **THESIS:** Observatorio Mensual + Tarjeta de Pulso de solo lectura y cero scroll: elimina la edición pesada dentro del calendario y concentra en una sola pantalla móvil la grilla mensual limpia arriba y el pulso resumido del día seleccionado abajo.
- **OWN-WORLD:** Superficies semánticas de la app (`--surface-card`, `--surface-inset`, `--border-subtle`), tipografía tabular (`tabular-nums`), cabecera sin truncados, días en reposo sin bordes con micro-puntos semánticos (`--status-success`, `--status-warning`, `--status-danger`, `--status-info`), chips de solo lectura y pie de métricas en una línea.
- **STORY:** Al abrir `/calendar`, el usuario ve todo el mes y el estado completo de hoy sin scrollear; al tocar cualquier día, la Tarjeta de Pulso actualiza al instante sus chips de hábitos/misiones y su línea de métricas (kcal, peso, fotos) para leer el día en un segundo sin fatiga.
- **FIRST VIEWPORT:** Arriba, tarjeta mensual compacta con mes completo (`Diciembre 2026`), subtítulo (`Día X de 75 · Y%`), píldora compacta de racha (`🔥 N`) y flechas `< >`, saltos rápidos (`Hoy`, `Semana`, `75 días`) y grilla de 5 filas de 36px sin leyenda pesada; abajo, Tarjeta de Pulso con fecha completa (`Miércoles 2 · Hoy`), badge `X / Y metas`, chips de hábitos/misiones en flex-wrap y pie de métricas en 1 línea (`kcal · kg · fotos`).
- **FORM:** Observatorio Mensual + Tarjeta de Pulso (candidato #6 de 7, deal lead), `seed:11becf7d648cd0f2`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
