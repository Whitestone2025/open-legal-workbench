# Skill Factory

Open Legal Workbench includes a comprehensive skill system for legal document generation and workflow automation.

## Overview

Skills are modular, reusable components that encapsulate specific legal operations. They can be combined into workflows to handle complex document generation scenarios.

## Available Skills

### Document Generation

- **contract-generator** - Generate legal contracts from templates
- **agreement-builder** - Build multi-party agreements
- **policy-creator** - Create organizational policies
- **notice-generator** - Generate legal notices and notifications

### Data Processing

- **data-extractor** - Extract structured data from legal documents
- **clause-analyzer** - Analyze and categorize contract clauses
- **compliance-checker** - Verify regulatory compliance

### Workflow Skills

- **review-coordinator** - Coordinate multi-party document reviews
- **approval-manager** - Manage approval workflows
- **version-controller** - Track document versions and changes

## Skill Structure

Each skill follows a standard structure:

```
skills/
├── skill-name/
│   ├── SKILL.md          # Skill documentation
│   ├── index.mjs         # Main implementation
│   ├── templates/        # Document templates
│   └── tests/           # Skill tests
```

## Creating Custom Skills

### 1. Define Skill Metadata

```yaml
name: my-custom-skill
version: 1.0.0
description: Custom skill for specific legal operations
inputs:
  - name: clientData
    type: object
    required: true
outputs:
  - name: generatedDocument
    type: document
```

### 2. Implement Skill Logic

```javascript
export default async function(context) {
  const { clientData, templates } = context;
  
  // Process input data
  const processedData = await processData(clientData);
  
  // Generate document
  const document = await generateDocument(processedData, templates);
  
  return { generatedDocument: document };
}
```

### 3. Add Tests

```javascript
import { test } from 'node:test';
import assert from 'node:assert';
import mySkill from './index.mjs';

test('my skill generates correct output', async () => {
  const result = await mySkill({
    clientData: { name: 'Test Client' },
    templates: {}
  });
  
  assert.ok(result.generatedDocument);
});
```

## Skill Composition

Skills can be composed into workflows:

```yaml
workflow: contract-generation
steps:
  - skill: data-extractor
    input: rawDocument
  - skill: clause-analyzer
    input: extractedData
  - skill: contract-generator
    input: analyzedClauses
  - skill: compliance-checker
    input: generatedContract
```

## Security Considerations

- Skills run in isolated contexts
- No direct access to credentials
- All external operations require explicit grants
- Audit trail maintained for all skill executions

## Best Practices

1. **Single Responsibility** - Each skill should do one thing well
2. **Idempotency** - Skills should produce same output for same input
3. **Error Handling** - Gracefully handle missing or invalid inputs
4. **Documentation** - Provide clear SKILL.md with examples
5. **Testing** - Include comprehensive test coverage

## Integration with Google Workspace

Skills can interact with Google Workspace through the host executor:

```javascript
import { executeWithGrant } from '../runtime/security/host-executor.mjs';

export default async function(context) {
  const { grantId, account } = context;
  
  const action = {
    type: 'drive.createFolder',
    params: { name: 'Client Documents' }
  };
  
  const result = await executeWithGrant(action, account, grantId);
  
  return { folderId: result.folderId };
}
```

## Troubleshooting

See [TROUBLESHOOTING.md](./manuals/TROUBLESHOOTING.md) for common skill issues and solutions.
