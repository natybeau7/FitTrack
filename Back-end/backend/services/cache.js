// A very small memory cache. Saved answers are forgotten after some time or when the server restarts.
// It saves API requests when the same search is repeated.

function createCache(minutes, maxItems) {
    const items = new Map();

    function get(key) {
        const item = items.get(key);
        if (item === undefined) {
            return null;
        }
        if (Date.now() > item.expires) {
            items.delete(key);
            return null;
        }
        return item.value;
    }

    function set(key, value) {
        if (items.size >= maxItems) {
            // Remove the oldest saved answer
            items.delete(items.keys().next().value);
        }
        items.set(key, { value: value, expires: Date.now() + minutes * 60 * 1000 });
    }

    return { get: get, set: set };
}

module.exports = { createCache };
