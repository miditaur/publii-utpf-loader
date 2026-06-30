# Publii UTPF Loader

**Publii UTPF Loader** is a synchronous TinyMCE plugin loader designed for Publii themes.

It loads custom TinyMCE plugins from a simple `plugins.json` registry before Publii initializes TinyMCE. This allows custom plugins to be registered in `tinymce.PluginManager` before `tinymce.override.json` is parsed by Publii.

> Current status: tested in Publii. It is not yet claimed to be a universal loader for every TinyMCE integration.

## Purpose

The loader is intended to be a stable base component for the future **Publii Universal Editor Pack (PUEP)**.

It does not modify Publii core files and does not require plugin-specific code inside the loader.

## Files

```text
tinymce.script.js
assets/
    editor-plugins/
        plugins.json
        plugin-name/
            plugin.js
```

## Installation in a Publii theme

Copy `tinymce.script.js` into the root of the active Publii theme.

Create the plugin registry and plugin folders:

```text
assets/editor-plugins/plugins.json
assets/editor-plugins/sample/plugin.js
```

A minimal `plugins.json`:

```json
[
    "sample"
]
```

Each entry must match the plugin directory name exactly. The loader will load:

```text
assets/editor-plugins/sample/plugin.js
```

## Plugin structure

Each plugin is stored in its own directory:

```text
assets/editor-plugins/myplugin/plugin.js
```

Each `plugin.js` must register itself using:

```js
tinymce.PluginManager.add('myplugin', function (editor) {
    // plugin implementation
});
```

## plugins.json rules

`plugins.json` is only a registry of plugin directory names.

Allowed:

```json
[
    "faq",
    "footnote",
    "readingtime"
]
```

Do not store versions, authors, toolbar configuration, CSS, SVG, dependencies, or other metadata in `plugins.json`.

## Loader behavior

The loader automatically:

- detects its own theme directory;
- verifies that TinyMCE exists;
- verifies `tinymce.PluginManager`;
- reads `assets/editor-plugins/plugins.json`;
- removes duplicate plugin names;
- checks whether each `plugin.js` exists;
- loads plugin scripts synchronously;
- logs loaded, skipped, missing, and failed plugins;
- prints a final summary.

Example console summary:

```text
Publii UTPF Loader Summary
Version  : 1.0.3
TinyMCE  : 5.10.9
Manifest : 18 plugins
Loaded   : 18
Skipped  : 0
Missing  : 0
Failed   : 0
Time     : 12 ms
```

## Why synchronous loading?

Publii initializes TinyMCE immediately after loading `tinymce.script.js`. Custom plugins must therefore be registered before TinyMCE reads the `plugins` and `toolbar` options from `tinymce.override.json`.

## Adding a new plugin

1. Create a directory:

```text
assets/editor-plugins/myplugin/
```

2. Add:

```text
plugin.js
```

3. Add the directory name to `plugins.json`:

```json
[
    "myplugin"
]
```

The loader itself must not be changed when adding plugins.

## Important notes

Folder names must match `plugins.json` entries byte-for-byte. Hidden Unicode characters, extra spaces, different underscore characters, or case differences can cause `plugin.js` to be reported as missing.

## Current limitations

- Tested only in Publii.
- No automatic directory scanning.
- No dependency system.
- No CSS loader.
- No async loading.

These limitations are intentional for the Publii-compatible 1.0.x branch.

## License

MIT License.
