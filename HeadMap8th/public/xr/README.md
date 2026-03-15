# 8th Wall XR Engine Files

Place the following files in this directory:

## Required Files

1. **`xr.js`** — The 8th Wall XR Engine binary
2. **`xrextras.js`** — XRExtras UI helpers

## How to Get Them

### Option A: From GitHub (Recommended)
```bash
# Clone the 8th Wall engine repo
git clone https://github.com/8thwall/engine.git

# Copy the standalone engine
cp engine/xr-standalone/xr.js ./

# Clone the main 8thwall repo for XRExtras
git clone https://github.com/8thwall/8thwall.git

# Build XRExtras or use the pre-built version
cp 8thwall/packages/xrextras/dist/xrextras.js ./
```

### Option B: From 8th Wall Desktop
1. Download 8th Wall Desktop from https://8thwall.org/downloads
2. Create a Face Effects project
3. Export and find xr.js in the build output

## Face Tracking Chunk
The `data-preload-chunks="face"` attribute on the script tag
in index.html tells the engine to preload face tracking models.
Make sure the face tracking chunk files are also in this directory
(they come bundled with xr-standalone.zip).
