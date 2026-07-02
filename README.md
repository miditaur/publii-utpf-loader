# Universal TinyMCE Plugin Framework (UTPF) Runtime

**Version:** 1.1.4  
**Author:** Yurii Cherniievskyi  
**License:** MIT

## Overview

UTPF Runtime is a lightweight, Publii-compatible runtime for loading external TinyMCE plugins without modifying the Publii core.

The runtime provides:

- automatic plugin loading;
- plugin manifest support;
- compact TinyMCE toolbar mode;
- automatic plugin button sizing;
- synchronous initialization compatible with Publii;
- extended `tinymce.override.json` configuration.

---

# Features

## Plugin Loader

Plugins are loaded from

```

assets/editor-plugins/

```

using

```

plugins.json

```

Example:

```json
{
  "plugins": [
    { "id": "faq" },
    { "id": "footnote" },
    { "id": "steps" }
  ]
}
```

---

## UTPF Configuration

Runtime reads

```

tinymce.override.json

```

and processes the

```json
{
  "utpf": {

  }
}
```

section.

Example:

```json
"utpf": {
    "compactToolbar": true,
    "toolbarButtonWidth": 24,
    "toolbarButtonHeight": 24,
    "toolbarRowHeight": 26,

    "toolbarPaddingX": 2,
    "toolbarPaddingY": 1,

    "iconWidth": 13,
    "iconHeight": 13,

    "fontSize": 11,

    "pluginButtonMode": "auto"
}
```

---

# Extended TinyMCE Configuration

UTPF extends TinyMCE by allowing several configuration options to be written either as a normal TinyMCE string **or** as a JSON array.

Supported options:

- plugins
- toolbar
- toolbar1
- toolbar2
- toolbar3
- toolbar4
- toolbar5
- menubar
- contextmenu

---

## Standard TinyMCE syntax

```json
"plugins": "lists link table code"
```

---

## UTPF syntax

```json
"plugins": [
    "lists link",
    "table",
    "code"
]
```

Both forms are fully supported.

---

Toolbar example:

```json
"toolbar3": [
    "add_signature add_signature_en add_sources_list|",
    "steps|",
    "utficon|",
    "yesbutton nobutton|",
    "faq|",
    "footnote footnoteDelete footnoteRenumber|",
    "internal-definition-linker"
]
```

Runtime automatically converts arrays into TinyMCE-compatible strings before editor initialization.

---

# Project structure

```
theme/
│
├── tinymce.script.js
├── tinymce.override.json
│
└── assets/
    └── editor-plugins/
        ├── plugins.json
        ├── faq/
        ├── footnote/
        ├── steps/
        └── ...
```

---

# Compatibility

- Publii
- TinyMCE 5+
- No Publii core modifications required

---

# License

MIT License

Copyright (c) 2026 Yurii Cherniievskyi
