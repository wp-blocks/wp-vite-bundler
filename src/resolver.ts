const WORDPRESS_NAMESPACE = "@wordpress/";
const NSEXCLUDE = ["icons", "interface"];

export const wordpressMatch = new RegExp(`^${WORDPRESS_NAMESPACE}(?!(${NSEXCLUDE.join("|")})).*$`);

// 💡 FIX 1: Map React and ReactDOM to wp.element, and remove the window. prefix
// to match DependencyExtractionWebpackPlugin perfectly.
export const external: Record<string, string> = {
    jquery: "jQuery",
    "lodash-es": "lodash",
    lodash: "lodash",
    moment: "moment",
    react: "wp.element",
    "react-dom": "wp.element",
    "@babel/runtime/regenerator": "regeneratorRuntime",
};

export const wpModules = [
    'a11y', 'annotations', 'api-fetch', 'autop', 'blob', 'block-directory',
    'block-editor', 'block-library', 'block-serialization-default-parser',
    'blocks', 'components', 'compose', 'core-data', 'customize-widgets',
    'data', 'data-controls', 'date', 'deprecated', 'dom', 'dom-ready',
    'edit-post', 'edit-site', 'edit-widgets', 'editor', 'element',
    'escape-html', 'format-library', 'hooks', 'html-entities', 'i18n',
    'is-shallow-equal', 'keyboard-shortcuts', 'keycodes', 'list-reusable-blocks',
    'media-utils', 'notices', 'nux', 'plugins', 'preferences',
    'preferences-persistence', 'primitives', 'priority-queue', 'redux-routine',
    'reusable-blocks', 'rich-text', 'server-side-render', 'shortcode',
    'style-engine', 'token-list', 'url', 'viewport', 'warning', 'widgets',
    'wordcount',
];

/**
 * Returns a custom global resolver that maps external libraries and objects to their WordPress counterparts
 */
export function resolveGlobals(id: string) {
    if (Object.prototype.hasOwnProperty.call(external, id) && external[id]) {
        return external[id];
    }

    if (id in external) {
        return external[id];
    }

    if (wordpressMatch.test(id)) {
        // 💡 FIX 2: Replace window.wp. with just wp.
        // Example: @wordpress/blocks becomes wp.blocks
        return id
            .replace(new RegExp(`^${WORDPRESS_NAMESPACE}`), "wp.")
            .replace(/\//g, ".")
            .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    }

    return "";
}
