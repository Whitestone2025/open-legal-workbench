# Quickstart - Open Legal Workbench RC.8

## Requisitos previos

- Node.js 18+ 
- Hermes Desktop (opcional, para UI)
- LibreOffice (para renderizado DOCX/PDF)
- Poppler (para procesamiento PDF)

## Instalación

```bash
npm install
```

## Verificación del sistema

```bash
# Verificar que todos los componentes están instalados
npm run doctor

# Ejecutar suite completa de tests
npm test
```

## Configuración inicial

### 1. Inicializar perfil

```bash
node scripts/olw-profile.mjs install --root ./my-firm
```

### 2. Configurar modelos

Crear `models.json`:

```json
{
  "primary": { "provider": "openai", "model": "gpt-4" },
  "research": { "provider": "openai", "model": "gpt-4" },
  "review": { "provider": "openai", "model": "gpt-4" },
  "fast": { "provider": "openai", "model": "gpt-3.5-turbo" },
  "vision": { "provider": "openai", "model": "gpt-4-vision-preview" },
  "goal_judge": { "provider": "openai", "model": "gpt-4" }
}
```

Aplicar configuración:

```bash
node scripts/olw.mjs configure-models --root ./my-firm --file models.json
```

### 3. Autenticar proveedores

```bash
# Google Workspace (requiere atestación NemoClaw)
node scripts/olw.mjs configure-google --root ./my-firm --file google-config.json
```

### 4. Verificar configuración

```bash
node scripts/doctor.mjs ./my-firm
```

## Uso básico

### Crear cliente

```bash
node scripts/olw.mjs create-client --root ./my-firm --file client.json --actor-id lawyer-001
```

### Abrir asunto

```bash
node scripts/olw.mjs open-matter --root ./my-firm --file matter.json --actor-id lawyer-001
```

### Ejecutar paquete

```bash
node scripts/olw.mjs run-package --root ./my-firm --file package.json --actor-id lawyer-001
```

## Seguridad

RC.8 implementa múltiples capas de seguridad:

- **Aislamiento de credenciales**: Las credenciales Google nunca entran al entorno Hermes
- **Host-state separado**: El estado de autenticación vive fuera del perfil
- **Atestación NemoClaw**: Requiere sandbox atestado para automatización Google
- **Modo prepare-only**: Hermes nativo solo prepara, no ejecuta automáticamente
- **Provider-auth aislado**: Cada proveedor tiene su propio auth separado
- **Migración reversible**: El estado RC.7 puede migrarse y revertirse

## Troubleshooting

### "GOOGLE_HARDENING_REQUIRED"

Significa que falta atestación NemoClaw válida. La automatización Google está bloqueada por seguridad.

### "Shared auth global detected"

El sistema detectó auth compartido, lo cual viola la política de aislamiento. Elimina `shared-auth.json`.

### "Attestation expired"

La atestación NemoClaw expiró. Renueva la atestación del sandbox.

### "LibreOffice not found"

Instala LibreOffice desde https://www.libreoffice.org/ o configura la ruta manualmente.

## Documentación completa

- [Manual del abogado](./MANUAL.md)
- [Arquitectura de seguridad](./SECURITY-ARCHITECTURE.md)
- [Troubleshooting avanzado](./manuals/TROUBLESHOOTING.md)
- [Skill fábrica](./SKILL-FACTORY.md)
