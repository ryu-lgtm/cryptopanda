self.onmessage = function(e) {
    var d = e.data.data;
    var W = e.data.width;
    var H = e.data.height;
    var stride = W * 4;

    // Pass 1: Chroma key + spill suppression
    for (var i = 0; i < d.length; i += 4) {
        var r = d[i], g = d[i + 1], b = d[i + 2];
        if (g > 70 && g > r * 1.2 && g > b * 1.2) {
            d[i + 3] = 0;
        } else if (g > 50 && g > r && g > b) {
            var excess = g - Math.max(r, b);
            d[i + 1] = g - excess * 0.85;
            d[i + 3] = Math.max(0, Math.min(255, 255 - excess * 3));
        }
    }

    // Pass 2: Multi-pass edge erosion (2px inward)
    for (var ep = 0; ep < 2; ep++) {
        var erode = new Uint8Array(W * H);
        for (var y = 1; y < H - 1; y++) {
            for (var x = 1; x < W - 1; x++) {
                var idx = (y * W + x) * 4;
                if (d[idx + 3] > 0) {
                    if (d[idx - 4 + 3] === 0 || d[idx + 4 + 3] === 0 ||
                        d[idx - stride + 3] === 0 || d[idx + stride + 3] === 0) {
                        erode[y * W + x] = 1;
                    }
                }
            }
        }
        for (var j = 0; j < erode.length; j++) {
            if (erode[j]) d[j * 4 + 3] = 0;
        }
    }

    // Pass 3: 3-layer feathered edge blur
    var alphaFade = [0.25, 0.5, 0.75];
    var offsets = [-4, 4, -stride, stride];
    for (var layer = 0; layer < 3; layer++) {
        var edge = new Uint8Array(W * H);
        for (var y2 = 1; y2 < H - 1; y2++) {
            for (var x2 = 1; x2 < W - 1; x2++) {
                var idx2 = (y2 * W + x2) * 4;
                if (d[idx2 + 3] > 0) {
                    if (d[idx2 - 4 + 3] === 0 || d[idx2 + 4 + 3] === 0 ||
                        d[idx2 - stride + 3] === 0 || d[idx2 + stride + 3] === 0) {
                        edge[y2 * W + x2] = 1;
                    }
                }
            }
        }
        var fade = alphaFade[layer];
        for (var k = 0; k < edge.length; k++) {
            if (edge[k]) {
                var bi = k * 4;
                var count = 0, sr = 0, sg = 0, sb = 0;
                for (var n = 0; n < 4; n++) {
                    var ni = bi + offsets[n];
                    if (ni >= 0 && ni < d.length && d[ni + 3] > 0) {
                        sr += d[ni]; sg += d[ni + 1]; sb += d[ni + 2];
                        count++;
                    }
                }
                if (count > 0) {
                    d[bi] = (d[bi] + sr / count) / 2;
                    d[bi + 1] = (d[bi + 1] + sg / count) / 2;
                    d[bi + 2] = (d[bi + 2] + sb / count) / 2;
                }
                d[bi + 3] = Math.round(d[bi + 3] * fade);
            }
        }
    }

    // Transfer back
    self.postMessage({ data: d }, [d.buffer]);
};
