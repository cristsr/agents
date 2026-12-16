# Components: soporte de partes

```mermaid
flowchart TB
  subgraph lib["scripts/lib"]
    profile("profile.mjs")
    story("story.mjs")
    slices("slices.mjs")
  end
  subgraph gates["scripts"]
    status("status.mjs")
    validate("validate-artifacts.mjs")
    vprofile("validate-profile.mjs")
  end
  contract("contracts/SLICES.md")
  template("contracts/sdd-profile.template.yaml")
  ref("references/project-profile.md")
  skills("skills/sdd")

  story --> profile
  story --> slices
  status --> story
  status --> slices
  validate --> story
  validate --> slices
  vprofile --> template
  skills --> ref
  ref --> contract
  skills --> status
```

`slices.mjs` y `contracts/SLICES.md` son nuevos; el resto se modifica.
