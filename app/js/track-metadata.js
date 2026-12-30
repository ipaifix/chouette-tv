/* Playback metadata for AVPlay streams where extra_info contains only a MIME type. */
var TrackMetadata = (function () {
    'use strict';

    var MAX_BYTES = 65536;

    /* Only walk EBML elements on the Segment → Tracks → TrackEntry path.
     * Never scan video frames for byte patterns that might resemble a language. */
    function matroska(buffer) {
        var bytes = new Uint8Array(buffer);
        if (bytes.length > MAX_BYTES) { return []; }
        function readInt(start, end) {
            var n = 0;
            for (var i = start; i < end; i++) { n = n * 256 + bytes[i]; }
            return n;
        }
        function vint(offset, end, id) {
            var mask = 128, width = 1;
            while (mask && !(bytes[offset] & mask)) { mask >>= 1; width++; }
            if (!mask || offset + width > end || (id && width > 4)) { return null; }
            var value = id ? bytes[offset] : bytes[offset] & (mask - 1);
            for (var i = 1; i < width; i++) { value = value * 256 + bytes[offset + i]; }
            return { value: value, next: offset + width };
        }
        function walk(start, end, visit) {
            while (start < end) {
                var id = vint(start, end, true);
                var size = id && vint(id.next, end, false);
                if (!size) { return; }
                var next = size.next + size.value;
                // The Segment normally extends beyond the requested prefix.
                if (next > end && id.value !== 0x18538067) { return; }
                if (visit(id.value, size.next, Math.min(end, next))) { return; }
                start = next;
            }
        }
        function stringAt(start, end) {
            if (end - start > 384) { return ''; }
            var encoded = '';
            for (var i = start; i < end; i++) { encoded += '%' + ('0' + bytes[i].toString(16)).slice(-2); }
            try { return decodeURIComponent(encoded).trim(); } catch (e) { return ''; }
        }
        var entries = [];
        function entry(id, start, end) {
            if (id !== 0xae) { return; }
            var track = { language: '', title: '' };
            walk(start, end, function (field, a, b) {
                if (field === 0x83 && b - a === 1) { track.type = readInt(a, b); }
                if (field === 0x22b59c && !track.language) { track.language = stringAt(a, b); }
                if (field === 0x22b59d) { track.language = stringAt(a, b); }
                if (field === 0x536e) { track.title = stringAt(a, b); }
            });
            if (track.type === 17) { entries.push(track); }
        }
        if (readInt(0, 4) !== 0x1a45dfa3) { return []; }
        walk(0, bytes.length, function (id, start, end) {
            if (id !== 0x18538067) { return; }
            walk(start, end, function (field, a, b) {
                if (field === 0x1654ae6b) { walk(a, b, entry); return true; }
                return field === 0x1f43b675;
            });
            return true;
        });
        return entries;
    }

    /* Ask only for a bounded prefix of the current film or episode. Servers
     * ignoring byte ranges must not start a second full download. */
    function readHeader(url, done) {
        var request;
        try {
            request = new XMLHttpRequest();
            request.open('GET', url, true);
            request.responseType = 'arraybuffer';
            request.timeout = 3500;
            request.setRequestHeader('Range', 'bytes=0-' + (MAX_BYTES - 1));
            request.onreadystatechange = function () {
                if (request.readyState !== 2) { return; }
                if (request.status !== 206 || Number(request.getResponseHeader('Content-Length')) > MAX_BYTES) {
                    request.abort();
                }
            };
            request.onprogress = function (event) { if (event.loaded > MAX_BYTES) { request.abort(); } };
            // Finish even on range rejection, timeout or malformed data.
            request.onloadend = function () { done([]); };
            request.onload = function () {
                if (request.status !== 206 || !request.response || request.response.byteLength > MAX_BYTES) { return; }
                var tracks = matroska(request.response);
                if (tracks.length) {
                    request.onloadend = null;
                    done(tracks);
                }
            };
            request.send();
        } catch (e) { return null; }
        return function () { request.abort(); };
    }

    return { matroska: matroska, readHeader: readHeader };
})();
