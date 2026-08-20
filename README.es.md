# Open Legal Workbench

[![CI](https://github.com/Whitestone2025/open-legal-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/Whitestone2025/open-legal-workbench/actions/workflows/ci.yml)
[![Licencia: Apache-2.0](https://img.shields.io/badge/Licencia-Apache--2.0-blue.svg)](LICENSE)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933.svg)](package.json)
[![Hermes 0.20+](https://img.shields.io/badge/Hermes-0.20%2B-6f42c1.svg)](distribution.yaml)

[English](README.md) · **Español**

Open Legal Workbench es un sistema open source de operaciones jurídicas, construido mediante clean room y diseñado para ejecutarse como un perfil aislado de [Hermes Agent](https://github.com/nousresearch/hermes-agent). Ayuda al abogado a organizar clientes y asuntos, ingerir evidencia, realizar investigación trazable, redactar y revisar paquetes documentales, y preparar acciones controladas en Workspace, mientras conserva el criterio jurídico y toda aprobación trascendente bajo responsabilidad de un profesional calificado.

Es una mesa de trabajo para abogados, no una fuente de asesoría jurídica. No incluye derecho sustantivo de una jurisdicción, datos de clientes, identidad de una firma, plantillas privadas, cuentas cloud, credenciales OAuth ni tokens de autorización.

> **Estado de la versión:** `0.1.0-rc.5` es un candidato de release bajo auditoría final de distribución pública. Utiliza datos sintéticos o no productivos hasta que estén disponibles la release publicada y su evidencia de instalación.

## Por qué existe

El trabajo jurídico no consiste únicamente en generar un documento. Un sistema confiable debe preservar la fuente, identificar cliente y asunto, separar hechos de supuestos, registrar autoridad y procedencia, exigir revisión independiente, conservar versiones y detenerse antes de cualquier efecto externo no autorizado.

Open Legal Workbench proporciona esos controles como un perfil portátil de Hermes que cada abogado configura con sus propios clientes, asuntos, fuentes, conocimiento, plantillas, jurisdicciones, áreas de práctica, modelos, cuenta opcional de Workspace y procedimientos profesionales de aprobación.

## Qué incluye

- **Distribución Hermes aislada** — una firma y una raíz por perfil, con instalación, diagnóstico, actualización, respaldo y rollback explícitos.
- **Legal Control Plane** — alcance exacto firma/cliente/asunto/corrida, política deny-by-default, artefactos inmutables, eventos encadenados por hash, aprobaciones vigentes, ejecutores separados, readback y receipts idempotentes.
- **Ciclo completo del asunto** — inicialización de firma, alta de cliente, conflictos, engagement, apertura, ingesta, investigación, redacción, revisión independiente, render y plan de entrega.
- **11 roles jurídicos delimitados** — inteligencia legal, secretaría, paralegal, investigación, redacción, archivos, privacidad, revisión y producción documental.
- **39 skills con carga progresiva** — capacidades jurídicas y operativas atómicas que se cargan sólo cuando se necesitan.
- **Ocho workflows supervisados** — máquinas de estado repetibles para firma, asuntos, documentos, investigación, ensamblaje, entrega y migración.
- **Sistema de packs propiedad del abogado** — packs de firma, jurisdicción, práctica, producto y plantilla con cuarentena inmutable, revisión de derechos, firmas, activación humana y rollback.
- **Fábrica documental** — modelos canónicos, HTML/DOCX deterministas, conversión gobernada a PDF, anclas estables, consistencia de paquete y QA visual.
- **Almacenamiento local-first** — originales direccionados por contenido, versiones inmutables, ledgers append-only, índices reconstruibles, respaldos verificados y migración reversible.
- **Hermes Desktop** — slots explícitos de modelos y Browser interno observable, limitado por alcance y detenido antes de efectos externos.
- **Google Workspace opcional** — Drive, Docs, Sheets, Slides, Forms, Gmail, Calendar, Meet, Contacts, Tasks y Chat mediante un ejecutor gobernado del host.
- **Hardening NemoClaw opcional** — límite NVIDIA NemoClaw/OpenShell atestado y fail-closed para despliegues de mayor riesgo.
- **Cadena de suministro** — scanner de publicación, SBOM CycloneDX determinista, packs públicos firmados, archivos reproducibles y CI multiplataforma.

## Modelo de seguridad

```mermaid
flowchart LR
  U["Abogado calificado"] -->|instrucciones y aprobaciones| H["Perfil Hermes aislado"]
  H --> C["Legal Control Plane"]
  C --> S["Storage del asunto"]
  C --> D["Fábrica documental"]
  C --> P["Packs del abogado"]
  C -->|acción preparada| A["Gateway de aprobación"]
  A -->|aprobación exacta y vigente| E["Ejecutor separado en host"]
  E -->|readback y receipt| C
  E -. opcional .-> G["Google Workspace"]
  N["NemoClaw / OpenShell"] -. sandbox opcional .-> H
```

El sistema puede organizar evidencia, preparar investigación y redactar productos de trabajo. No puede sustituir al abogado responsable de la asesoría, estrategia, decisión de conflictos, revisión profesional, aprobación, firma, entrega o presentación.

Los efectos externos están denegados por defecto. Una aprobación nunca ejecuta su propia acción. Las credenciales de Google permanecen en estado privado del host y nunca se incluyen en el repositorio ni se entregan al sandbox del agente NemoClaw.

Antes de evaluar el sistema con información real, consulta el [modelo de amenazas](docs/security/THREAT-MODEL.md), la [política de seguridad](SECURITY.md) y el [disclaimer jurídico](DISCLAIMER.md).

## Requisitos

### Núcleo

- Node.js 22 o posterior.
- Hermes Agent 0.20.0 o una versión posterior compatible.
- Git para instalar desde el código fuente.

### Componentes opcionales

- LibreOffice (`soffice`) para convertir a PDF.
- Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`) para revisar visualmente cada página.
- Un cliente OAuth Desktop de Google Cloud y una cuenta Workspace propiedad del abogado para el adaptador Google.
- NVIDIA NemoClaw/OpenShell para sandbox reforzado. NemoClaw está en fase alpha y no se instala automáticamente.

## Inicio rápido

Clona el repositorio y elige una raíz nueva y vacía. Nunca apuntes el instalador a un home de Hermes existente.

```bash
git clone https://github.com/Whitestone2025/open-legal-workbench.git
cd open-legal-workbench

node scripts/olw-profile.mjs install --root ./olw-home
node scripts/olw-profile.mjs doctor --root ./olw-home
```

Inicializa la firma y abre Hermes:

```bash
scripts/olw init \
  --root ./olw-home \
  --firm-id frm_example001 \
  --firm-name "Example Legal Practice" \
  --jurisdiction XX-DEMO

./olw-home/profiles/open-legal-workbench/scripts/olw-hermes
```

En Windows utiliza `olw-home\profiles\open-legal-workbench\scripts\olw-hermes.cmd`.

## Demostración sintética

Los fixtures incluidos no contienen derecho sustantivo, clientes reales ni decisiones jurídicas reutilizables.

```bash
npm run demo
npm run operation:canary
```

La demostración recorre el ciclo local completo y se detiene en la aprobación profesional con cero efectos externos. Consulta el [caso sintético](docs/demo/SYNTHETIC-CASE.md).

## Operar un cliente y un asunto

```bash
scripts/olw create-client --root ./olw-home --file ./fixtures/synthetic/operator/client.json --actor-id usr_lawyer001
scripts/olw open-matter --root ./olw-home --file ./fixtures/synthetic/operator/matter.json --actor-id usr_lawyer001
scripts/olw ingest-source --root ./olw-home --scope-file ./fixtures/synthetic/operator/scope.json --file ./fixtures/synthetic/operator/source.txt --media-type text/plain --source-name synthetic-source --observed-at 2026-01-01T00:00:00Z --actor-id usr_lawyer001
scripts/olw run-package --root ./olw-home --file ./fixtures/synthetic/operator/run-package.json --actor-id usr_lawyer001
scripts/olw run-status --root ./olw-home --scope-file ./fixtures/synthetic/operator/scope.json
```

Los comandos fallan de forma cerrada cuando falta alcance, conflicto, engagement, vínculo de fuentes, revisión o aprobación. Consulta el [manual del abogado](docs/manuals/LAWYER-MANUAL.md) y el [contrato operativo](docs/architecture/FIRM-OPERATION.md).

## Incorporar contenido jurídico propio

El proyecto no distribuye derecho sustantivo ni plantillas productivas. Importa un pack propiedad del abogado a una cuarentena inmutable:

```bash
scripts/olw import-pack --root ./olw-home --source ./my-pack --actor-id usr_lawyer001
scripts/olw verify-packs --root ./olw-home
```

La importación no activa contenido. La activación exige una decisión separada y vigente de un profesional calificado vinculada al digest exacto. Los packs públicos o comunitarios también requieren una firma Ed25519 confiable. Consulta la [arquitectura de packs](docs/architecture/PACKS.md) y la [guía de autoría](docs/manuals/PACK-AUTHORING.md).

## Generar documentos

```bash
node scripts/olw-render.mjs \
  --input fixtures/synthetic/documents/professional-services-agreement.json \
  --output ./out

node scripts/verify-document-factory.mjs ./out/canary
```

La fábrica valida placeholders, valores compartidos, anclas estables, mínimos de páginas y consistencia entre documentos. Consulta [DOCUMENT-FACTORY.md](docs/architecture/DOCUMENT-FACTORY.md).

## Google Workspace opcional

Google permanece deshabilitado hasta que el abogado aporta y autoriza su propia cuenta. Ninguna cuenta del mantenedor, archivo OAuth, token o clave forma parte del repositorio o release.

```bash
scripts/olw install-google-connector --root ./olw-home
scripts/olw stage-google-credentials --root ./olw-home --file ./private/google-desktop-oauth.json
scripts/olw bind-google --root ./olw-home --account abogado@example.invalid --drive-root-id id-de-tu-raiz-privada
scripts/olw google-doctor --root ./olw-home
```

El archivo OAuth se guarda como estado privado modo `0600`. El adaptador funciona por defecto en sólo lectura/borrador; envíos, shares, joins, presentaciones y efectos similares requieren aprobación exacta y un ejecutor separado. Consulta [GOOGLE-WORKSPACE.md](docs/architecture/GOOGLE-WORKSPACE.md).

## Hardening opcional con NemoClaw

El modo reforzado se basa en el proyecto externo Apache-2.0 [NVIDIA NemoClaw](https://github.com/NVIDIA/NemoClaw). Open Legal Workbench fija una revisión firmada, no vendoriza ni instala automáticamente NemoClaw y no interpreta la presencia del binario como prueba de seguridad.

```bash
scripts/olw security-doctor --root ./olw-home --mode nemoclaw
```

El modo reforzado requiere una atestación privada coincidente sobre credenciales en gateway, política L7, mounts restringidos, controles de capacidades y el límite Linux o macOS. Si falta un control, el doctor devuelve `not-installed`, `unsupported` o `degraded`. Consulta [NEMOCLAW-HARDENING.md](docs/security/NEMOCLAW-HARDENING.md).

## Actualización y rollback

Las actualizaciones preservan autenticación, packs, sesiones, datos de clientes/asuntos y documentos.

```bash
node scripts/olw-profile.mjs update --root ./olw-home --source ./open-legal-workbench
node scripts/olw-profile.mjs rollback --root ./olw-home --backup id-de-tu-respaldo
```

## Estructura

| Ruta | Finalidad |
| --- | --- |
| `roles/` | Once contratos de roles profesionales |
| `skills/` | Treinta y nueve skills jurídicas y de sistema |
| `workflows/` | Ocho workflows supervisados e idempotentes |
| `contracts/` | Autoridad, ciclo de vida, conectores, storage y seguridad |
| `schemas/` | Registros verificables y límites de entrada/salida |
| `runtime/` | Control plane, storage, documentos, Hermes, conectores y seguridad |
| `packs/` | Ejemplos sintéticos de los cinco tipos de packs |
| `fixtures/synthetic/` | Inputs no productivos y resultados esperados |
| `docs/` | Arquitectura, manuales, decisiones, seguridad y auditorías |
| `scripts/` | CLI, ciclo del perfil, canarios, scanners y releases |
| `tests/` | Pruebas deterministas positivas y negativas |

## Desarrollo y verificación

La línea base no tiene dependencias npm de runtime ni desarrollo.

```bash
npm test
npm run test:core
npm run test:render
npm run scan
npm run sbom:check
npm run security:verify
npm run docs:verify
npm run release:verify
npm run verify
git diff --check
```

CI ejecuta la suite core en Ubuntu, macOS y Windows con Node.js 22 y 24. El job de render/release instala LibreOffice y Poppler, ejecuta la verificación completa y construye un archivo reproducible.

## Documentación

- [Manual del abogado](docs/manuals/LAWYER-MANUAL.md)
- [Guía del mantenedor](docs/manuals/MAINTAINER-GUIDE.md)
- [Resolución de problemas](docs/manuals/TROUBLESHOOTING.md)
- [Índice de arquitectura](docs/architecture/README.md)
- [Hermes Desktop](docs/architecture/HERMES-DESKTOP-RUNTIME.md)
- [Legal Control Plane](docs/architecture/LEGAL-CONTROL-PLANE.md)
- [Storage local](docs/architecture/LOCAL-STORAGE.md)
- [Google Workspace](docs/architecture/GOOGLE-WORKSPACE.md)
- [Hardening NemoClaw](docs/security/NEMOCLAW-HARDENING.md)
- [Auditoría del objetivo](docs/audits/GOAL-COMPLETION-AUDIT.md)

## Contribuir

Las contribuciones deben preservar la procedencia clean-room, el aislamiento cliente/asunto, la autoridad profesional humana y el límite entre distribución y estado. Lee [CONTRIBUTING.md](CONTRIBUTING.md), firma los commits conforme al [Developer Certificate of Origin](DCO.md) y ejecuta el gate completo antes de abrir un pull request.

No envíes datos de clientes, credenciales, plantillas privadas, material propietario copiado ni afirmaciones jurídicas sin respaldo.

## Seguridad y licencia

No abras un issue público que contenga credenciales, datos personales, documentos confidenciales o detalles de exploits. Sigue [SECURITY.md](SECURITY.md) y el [runbook de incidentes](docs/security/INCIDENT-RESPONSE.md).

El código y los fixtures sintéticos se distribuyen bajo la [Licencia Apache 2.0](LICENSE). Los packs propiedad del abogado conservan sus derechos. Hermes Agent, `gogcli`, NVIDIA NemoClaw, LibreOffice, Poppler y Node.js son componentes externos, no vendorized. Consulta [NOTICE](NOTICE), el [clearance](docs/compliance/LICENSE-CLEARANCE.md) y el [SBOM](sbom.cdx.json).

## Agradecimientos

Open Legal Workbench aprovecha [Hermes Agent](https://github.com/nousresearch/hermes-agent), el límite opcional [gogcli](https://github.com/openclaw/gogcli) para Google Workspace y el hardening opcional de [NVIDIA NemoClaw](https://github.com/NVIDIA/NemoClaw).
