/*!
 * Universal TinyMCE Plugin Framework (UTPF)
 * Publii-compatible synchronous TinyMCE loader
 * Version: 1.0.3
 * Copyright (c) 2026 Yurii Cherniievskyi
 * SPDX-License-Identifier: MIT
 *
 * Why synchronous loading is used here:
 * Publii initializes TinyMCE immediately after loading tinymce.script.js.
 * Therefore custom plugins must be registered in tinymce.PluginManager before
 * TinyMCE parses tinymce.override.json plugins/toolbar settings.
 */
(function () {
    'use strict';

    var LOADER_VERSION = '1.0.3';
    var LOG_PREFIX = '[UTPF Loader]';

    var PLUGIN_ROOT = 'assets/editor-plugins/';
    var MANIFEST_PATH = PLUGIN_ROOT + 'plugins.json';

    var FALLBACK_PLUGINS = [];

    var loaderStats = {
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
            throw new Error(
                'UTPF: TinyMCE is not loaded. ' +
                'tinymce.script.js must be loaded after tinymce.min.js.'
            );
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

            return xhr.status === 0 ||
                (xhr.status >= 200 && xhr.status < 300);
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

    function uniquePlugins(list) {
        var unique = [];
        var seen = Object.create(null);

        list.forEach(function (pluginId) {
            if (seen[pluginId]) {
                loaderStats.skipped += 1;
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

            loaderStats.manifest = plugins.length;
            logInfo(LOG_PREFIX, 'Manifest loaded:', manifestUrl, plugins);

            return plugins;
        } catch (error) {
            logError(
                LOG_PREFIX,
                'Failed to load manifest, using fallback:',
                manifestUrl,
                error
            );

            loaderStats.manifest = FALLBACK_PLUGINS.length;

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
            loaderStats.missing += 1;

            logWarn(
                LOG_PREFIX,
                'Plugin file not found. Check exact folder name and plugin.js:',
                pluginId,
                pluginUrl
            );

            return;
        }

        try {
            loadPluginScriptSync(pluginUrl);
            loaderStats.loaded += 1;

            logInfo(LOG_PREFIX, 'Loaded plugin:', pluginId, pluginUrl);
        } catch (error) {
            loaderStats.failed += 1;

            logError(
                LOG_PREFIX,
                'Failed to load plugin:',
                pluginId,
                pluginUrl,
                error
            );
        }
    }

    function logSummary() {
        var elapsed = Date.now() - loaderStats.started;

        if (window.console && window.console.groupCollapsed) {
            window.console.groupCollapsed(
                '%cUTPF Loader Summary',
                'color:#1976d2;font-weight:bold'
            );
        }

        logInfo('Version  :', LOADER_VERSION);
        logInfo('TinyMCE  :', getTinyMCEVersion());
        logInfo('Manifest :', loaderStats.manifest + ' plugins');
        logInfo('Loaded   :', loaderStats.loaded);
        logInfo('Skipped  :', loaderStats.skipped);
        logInfo('Missing  :', loaderStats.missing);
        logInfo('Failed   :', loaderStats.failed);
        logInfo('Time     :', elapsed + ' ms');

        if (window.console && window.console.groupEnd) {
            window.console.groupEnd();
        }
    }

    function loadAllPlugins() {
        ensureTinyMCE();

        logInfo(
            LOG_PREFIX,
            'Version',
            LOADER_VERSION,
            '| TinyMCE',
            getTinyMCEVersion(),
            '| Plugin root:',
            PLUGIN_ROOT
        );

        var themeBaseUrl = getThemeBaseUrl();
        var plugins = loadManifest(themeBaseUrl);

        plugins.forEach(function (pluginId) {
            loadPlugin(themeBaseUrl, pluginId);
        });

        logSummary();
    }

    loadAllPlugins();
}());