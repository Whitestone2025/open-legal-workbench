# Capability system

Open Legal Workbench separates responsibility, instructions, workflow state and execution authority.

## Four distinct layers

1. A role contract assigns responsibility and prohibitions. It does not grant tools, connector credentials or approval power.
2. A skill is one atomic preparation or review capability. Hermes discovers only its name and description, then reads the selected `SKILL.md` for the active work item.
3. A workflow orders skills as an idempotent state machine for one exact firm/client/matter/run scope.
4. The Legal Control Plane evaluates policy, records human decisions and permits a separate executor only when the exact action is eligible.

Combining these layers prevents a prompt or role label from silently becoming operational authority.

## Trust boundary

Only four skills may inspect raw material: artifact classification, intake structuring, authority retrieval and authority validation. They treat content as untrusted data, preserve source identity and return a structured or validated record. Drafting, package generation, rendering and communications accept normalized records only.

This is a data-flow boundary, not a promise to ignore malicious text. A workflow that connects raw material directly to a forbidden consumer is invalid.

## Review and approval

Every workflow declares that the review actor must differ from all actors who prepared the subject artifact version. Role contracts also prohibit reviewing or approving one's own output. Review produces findings; it does not approve.

Approval states have no skill and are assigned to `qualified-human`. They record a decision bound by the Legal Control Plane. A filing workflow ends at `ready-for-human-submit`; a delivery workflow ends at `ready-for-human-delivery`.

## Progressive disclosure

The discovery index consists only of `name` and `description`. Detailed inputs, steps, outputs and boundaries remain in the selected skill file. Tests ensure every declared capability has exactly one accountable role and one skill file, every workflow reference resolves, and raw-input skills remain in isolated workflow states.
