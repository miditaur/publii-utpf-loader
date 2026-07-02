/*!
 * Universal TinyMCE Plugin Framework (UTPF)
 * Publii-compatible synchronous TinyMCE runtime
 * Version: 1.1.4
 * Copyright (c) 2026 Yurii Cherniievskyi
 * SPDX-License-Identifier: MIT
 */
(function () {
    'use strict';

    var RUNTIME_VERSION = '1.1.4';
    var LOG_PREFIX = '[UTPF Runtime]';

    var PLUGIN_ROOT = 'assets/editor-plugins/';
    var MANIFEST_PATH = PLUGIN_ROOT + 'plugins.json';
    var OVERRIDE_PATH = 'tinymce.override.json';

    var FALLBACK_PLUGINS = [];
    var loadedPluginIds = [];

    var utpfConfig = {
        compactToolbar: false,

        toolbarButtonWidth: 24,
        toolbarButtonHeight: 24,
        toolbarRowHeight: 26,

        toolbarPaddingX: 2,
        toolbarPaddingY: 1,

        iconWidth: 13,
        iconHeight: 13,

        fontSize: 11,

        pluginButtonMode: 'auto'
    };

    var runtimeStats = {
        manifest: 0,
        loaded: 0,
        skipped: 0,
        missing: 0,
        failed: 0,
        started: Date.now()
    };

    function logInfo() {
        if (window.console && window.console.log) {
            window.console.log.apply(window.console, arguments);
        }
    }

    function logWarn() {
        if (window.console && window.console.warn) {
            window.console.warn.apply(window.console, arguments);
        }
    }

    function logError() {
        if (window.console && window.console.error) {
            window.console.error.apply(window.console, arguments);
        }
    }

    function ensureTinyMCE() {
        if (typeof window.tinymce === 'undefined') {
            throw new Error('UTPF: TinyMCE is not loaded.');
        }

        if (!window.tinymce.PluginManager) {
            throw new Error('UTPF: TinyMCE PluginManager is not available.');
        }
    }

    function getTinyMCEVersion() {
        if (typeof window.tinymce === 'undefined') {
            return '?';
        }

        return (window.tinymce.majorVersion || '?') + '.' +
            (window.tinymce.minorVersion || '?');
    }

    function normalizeDir(url) {
        return String(url || '')
            .replace(/[#?].*$/, '')
            .replace(/[^\/]*$/, '');
    }

    function getCurrentScriptUrl() {
        if (document.currentScript && document.currentScript.src) {
            return document.currentScript.src;
        }

        var scripts = document.getElementsByTagName('script');

        for (var i = scripts.length - 1; i >= 0; i -= 1) {
            var src = scripts[i].src || '';

            if (src.indexOf('tinymce.script.js') !== -1) {
                return src;
            }
        }

        return '';
    }

    function getThemeBaseUrl() {
        var currentScriptUrl = getCurrentScriptUrl();

        if (!currentScriptUrl) {
            throw new Error('UTPF: Cannot determine tinymce.script.js URL.');
        }

        return normalizeDir(currentScriptUrl);
    }

    function joinUrl(base, relativePath) {
        return String(base || '').replace(/\/+$/, '') + '/' +
            String(relativePath || '').replace(/^\/+/, '');
    }

    function stripBom(text) {
        return String(text || '').replace(/^\uFEFF/, '');
    }

    function requestSync(method, url) {
        var xhr = new XMLHttpRequest();
        xhr.open(method, url, false);
        xhr.send(null);
        return xhr;
    }

    function fileExists(url) {
        try {
            var xhr = requestSync('HEAD', url);
            return xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300);
        } catch (error) {
            return false;
        }
    }

    function loadTextSync(url) {
        var xhr = requestSync('GET', url);

        if (xhr.status !== 0 && (xhr.status < 200 || xhr.status >= 300)) {
            throw new Error('HTTP ' + xhr.status + ' while loading ' + url);
        }

        return stripBom(xhr.responseText);
    }

    function toNumber(value, fallback) {
        var number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function normalizeText(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/[_\-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function loadUtpfConfig(themeBaseUrl) {
        var overrideUrl = joinUrl(themeBaseUrl, OVERRIDE_PATH);

        try {
            var data = JSON.parse(loadTextSync(overrideUrl));

            if (data && data.utpf && typeof data.utpf === 'object') {
                Object.keys(data.utpf).forEach(function (key) {
                    utpfConfig[key] = data.utpf[key];
                });

                logInfo(LOG_PREFIX, 'UTPF config loaded:', utpfConfig);
            } else {
                logInfo(LOG_PREFIX, 'No UTPF config block found. Defaults used.');
            }
        } catch (error) {
            logWarn(LOG_PREFIX, 'UTPF config not loaded. Defaults used:', overrideUrl);
        }
    }

    function uniquePlugins(list) {
        var unique = [];
        var seen = Object.create(null);

        list.forEach(function (pluginId) {
            if (seen[pluginId]) {
                runtimeStats.skipped += 1;
                logWarn(LOG_PREFIX, 'Duplicate plugin ignored:', pluginId);
                return;
            }

            seen[pluginId] = true;
            unique.push(pluginId);
        });

        return unique;
    }

    function normalizeManifest(data) {
        var plugins = [];

        if (Array.isArray(data)) {
            plugins = data.filter(function (id) {
                return typeof id === 'string' && id.trim();
            }).map(function (id) {
                return id.trim();
            });
        } else if (data && Array.isArray(data.plugins)) {
            plugins = data.plugins.filter(function (item) {
                return item &&
                    item.enabled !== false &&
                    typeof item.id === 'string' &&
                    item.id.trim();
            }).map(function (item) {
                return item.id.trim();
            });
        }

        return uniquePlugins(plugins);
    }

    function loadManifest(themeBaseUrl) {
        var manifestUrl = joinUrl(themeBaseUrl, MANIFEST_PATH);

        try {
            var data = JSON.parse(loadTextSync(manifestUrl));
            var plugins = normalizeManifest(data);

            runtimeStats.manifest = plugins.length;
            loadedPluginIds = plugins.slice();

            logInfo(LOG_PREFIX, 'Manifest loaded:', manifestUrl, plugins);

            return plugins;
        } catch (error) {
            logError(LOG_PREFIX, 'Failed to load manifest. Fallback plugins used:', manifestUrl, error);

            runtimeStats.manifest = FALLBACK_PLUGINS.length;
            loadedPluginIds = FALLBACK_PLUGINS.slice();

            return FALLBACK_PLUGINS;
        }
    }

    function loadPluginScriptSync(pluginUrl) {
        var code = loadTextSync(pluginUrl);
        var script = document.createElement('script');

        script.type = 'text/javascript';
        script.text = code + '\n//# sourceURL=' + pluginUrl;

        document.head.appendChild(script);
    }

    function loadPlugin(themeBaseUrl, pluginId) {
        var pluginUrl = joinUrl(
            themeBaseUrl,
            PLUGIN_ROOT + pluginId + '/plugin.js'
        );

        if (!fileExists(pluginUrl)) {
            runtimeStats.missing += 1;
            logWarn(LOG_PREFIX, 'Plugin file not found:', pluginId, pluginUrl);
            return;
        }

        try {
            loadPluginScriptSync(pluginUrl);
            runtimeStats.loaded += 1;
            logInfo(LOG_PREFIX, 'Loaded plugin:', pluginId, pluginUrl);
        } catch (error) {
            runtimeStats.failed += 1;
            logError(LOG_PREFIX, 'Failed to load plugin:', pluginId, pluginUrl, error);
        }
    }

    function getButtonLabel(button) {
        return button.getAttribute('aria-label') ||
            button.getAttribute('title') ||
            button.textContent ||
            '';
    }

    function isUtpfPluginButton(button) {
        var label = normalizeText(getButtonLabel(button));

        if (!label) {
            return false;
        }

        return loadedPluginIds.some(function (pluginId) {
            var normalizedPluginId = normalizeText(pluginId);

            return label === normalizedPluginId ||
                label.indexOf(normalizedPluginId) !== -1 ||
                normalizedPluginId.indexOf(label) !== -1;
        });
    }

    function compactTinyMceUi() {
        if (!utpfConfig.compactToolbar) {
            logInfo(LOG_PREFIX, 'Compact toolbar disabled by config.');
            return;
        }

        var buttonWidth = toNumber(utpfConfig.toolbarButtonWidth, 24);
        var buttonHeight = toNumber(utpfConfig.toolbarButtonHeight, 24);
        var rowHeight = toNumber(utpfConfig.toolbarRowHeight, 26);

        var paddingX = toNumber(utpfConfig.toolbarPaddingX, 2);
        var paddingY = toNumber(utpfConfig.toolbarPaddingY, 1);

        var iconWidth = toNumber(utpfConfig.iconWidth, 13);
        var iconHeight = toNumber(utpfConfig.iconHeight, 13);

        var fontSize = toNumber(utpfConfig.fontSize, 11);
        var innerLineHeight = Math.max(buttonHeight - 4, 10);

        var css = `
            .tox .tox-toolbar,
            .tox .tox-toolbar__primary,
            .tox .tox-toolbar__overflow {
                padding: 1px 2px !important;
                min-height: ${rowHeight}px !important;
            }

            .tox .tox-toolbar__group {
                padding: 0 2px !important;
                margin: 0 !important;
                min-height: ${rowHeight}px !important;
                align-items: center !important;
            }

            .tox .tox-tbtn,
            .tox .tox-split-button,
            .tox .tox-mbtn {
                height: ${buttonHeight}px !important;
                min-height: ${buttonHeight}px !important;
                padding-top: ${paddingY}px !important;
                padding-bottom: ${paddingY}px !important;
                margin-top: 0 !important;
                margin-bottom: 0 !important;
            }

            .tox .tox-tbtn:not(.tox-tbtn--select):not(.tox-tbtn--bespoke) {
                width: ${buttonWidth}px !important;
                min-width: ${buttonWidth}px !important;
                max-width: ${buttonWidth}px !important;
                padding-left: ${paddingX}px !important;
                padding-right: ${paddingX}px !important;
            }

            .tox .tox-tbtn--select,
            .tox .tox-tbtn--bespoke {
                width: auto !important;
                min-width: ${buttonWidth}px !important;
                max-width: none !important;
                height: ${buttonHeight}px !important;
                min-height: ${buttonHeight}px !important;
                padding: ${paddingY}px ${paddingX + 2}px !important;
            }

            .tox .tox-tbtn__select-label,
            .tox .tox-tbtn span {
                font-size: ${fontSize}px !important;
                line-height: ${innerLineHeight}px !important;
                white-space: nowrap !important;
                overflow: visible !important;
                text-overflow: clip !important;
                max-width: none !important;
            }

            .tox .tox-icon,
            .tox .tox-icon svg,
            .tox .tox-tbtn svg {
                width: ${iconWidth}px !important;
                height: ${iconHeight}px !important;
            }

            .tox .tox-split-button__chevron,
            .tox .tox-tbtn__select-chevron {
                width: 14px !important;
                height: ${innerLineHeight}px !important;
            }

            .tox .tox-toolbar__separator {
                height: ${innerLineHeight}px !important;
                margin: 2px 3px !important;
            }
        `;

        var styleId = 'utpf-compact-tinymce-ui-inline';
        var oldStyle = document.getElementById(styleId);

        if (oldStyle) {
            oldStyle.textContent = css;
        } else {
            var style = document.createElement('style');
            style.id = styleId;
            style.textContent = css;
            document.head.appendChild(style);
        }

        function applyFixedButtonWidth(button) {
            button.style.width = buttonWidth + 'px';
            button.style.minWidth = buttonWidth + 'px';
            button.style.maxWidth = buttonWidth + 'px';
            button.style.paddingLeft = paddingX + 'px';
            button.style.paddingRight = paddingX + 'px';
        }

        function applyAutoButtonWidth(button) {
            button.style.width = 'auto';
            button.style.minWidth = buttonWidth + 'px';
            button.style.maxWidth = 'none';
            button.style.paddingLeft = (paddingX + 2) + 'px';
            button.style.paddingRight = (paddingX + 2) + 'px';

            var label = button.querySelector('.tox-tbtn__select-label');

            if (label) {
                label.style.whiteSpace = 'nowrap';
                label.style.overflow = 'visible';
                label.style.textOverflow = 'clip';
                label.style.maxWidth = 'none';
            }
        }

        function normalizeToolbarButtons() {
            var buttons = document.querySelectorAll(
                '.tox .tox-toolbar button, ' +
                '.tox .tox-toolbar__primary button, ' +
                '.tox .tox-toolbar__overflow button'
            );

            buttons.forEach(function (button) {
                button.style.height = buttonHeight + 'px';
                button.style.minHeight = buttonHeight + 'px';
                button.style.paddingTop = paddingY + 'px';
                button.style.paddingBottom = paddingY + 'px';
                button.style.marginTop = '0';
                button.style.marginBottom = '0';

                if (isUtpfPluginButton(button)) {
                    applyAutoButtonWidth(button);
                    return;
                }

                if (
                    !button.classList.contains('tox-tbtn--select') &&
                    !button.classList.contains('tox-tbtn--bespoke')
                ) {
                    applyFixedButtonWidth(button);
                }
            });

            var icons = document.querySelectorAll(
                '.tox .tox-icon, ' +
                '.tox .tox-icon svg, ' +
                '.tox .tox-tbtn svg'
            );

            icons.forEach(function (icon) {
                icon.style.width = iconWidth + 'px';
                icon.style.height = iconHeight + 'px';
            });

            var groups = document.querySelectorAll('.tox .tox-toolbar__group');

            groups.forEach(function (group) {
                group.style.minHeight = rowHeight + 'px';
                group.style.alignItems = 'center';
            });
        }

        setTimeout(normalizeToolbarButtons, 300);
        setTimeout(normalizeToolbarButtons, 1000);
        setTimeout(normalizeToolbarButtons, 2000);

        var observer = new MutationObserver(function () {
            normalizeToolbarButtons();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        logInfo(LOG_PREFIX, 'Compact toolbar enabled with auto-width plugin buttons.');
    }

    function logSummary() {
        var elapsed = Date.now() - runtimeStats.started;

        if (window.console && window.console.groupCollapsed) {
            window.console.groupCollapsed(
                '%cUTPF Runtime Summary',
                'color:#1976d2;font-weight:bold'
            );
        }

        logInfo('Version  :', RUNTIME_VERSION);
        logInfo('TinyMCE  :', getTinyMCEVersion());
        logInfo('Manifest :', runtimeStats.manifest + ' plugins');
        logInfo('Loaded   :', runtimeStats.loaded);
        logInfo('Skipped  :', runtimeStats.skipped);
        logInfo('Missing  :', runtimeStats.missing);
        logInfo('Failed   :', runtimeStats.failed);
        logInfo('Time     :', elapsed + ' ms');

        if (window.console && window.console.groupEnd) {
            window.console.groupEnd();
        }
    }
  function normalizeTinyMceConfig(config) {
    if (!config || typeof config !== 'object') {
        return config;
    }

    [
	'plugins',
	'toolbar',
	'toolbar1',
	'toolbar2',
	'toolbar3',
	'toolbar4',
	'toolbar5',
	'menubar',
	'contextmenu']
        .forEach(function (key) {
            if (Array.isArray(config[key])) {
             config[key] = config[key]
    .map(function (item) {
        return String(item).trim();
    })
    .filter(Boolean)
    .join(' ');
            }
        });

    return config;
}

function patchTinyMceInit() {
    if (!window.tinymce || !window.tinymce.init || window.tinymce.__utpfInitPatched) {
        return;
    }

    var originalInit = window.tinymce.init;

    window.tinymce.init = function (config) {
        return originalInit.call(this, normalizeTinyMceConfig(config));
    };

    window.tinymce.__utpfInitPatched = true;

    logInfo(LOG_PREFIX, 'TinyMCE init config normalizer enabled.');
}
    function runUtpf() {
           ensureTinyMCE();

    patchTinyMceInit();

    logInfo(
        LOG_PREFIX,
        'Version',
        RUNTIME_VERSION,
        '| TinyMCE',
        getTinyMCEVersion(),
        '| Plugin root:',
        PLUGIN_ROOT
    );

    var themeBaseUrl = getThemeBaseUrl();

    loadUtpfConfig(themeBaseUrl);

    var plugins = loadManifest(themeBaseUrl);

    plugins.forEach(function (pluginId) {
        loadPlugin(themeBaseUrl, pluginId);
    });

    compactTinyMceUi();

    logSummary();
    }

    runUtpf();

}());
