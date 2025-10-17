<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/bundled/home_canvas

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key

3. Run the app:
   ```bash
   npm run dev
   ```
   This will start the frontend development server.
   - Frontend: http://localhost:5173

## Features

### Product Loading from Local JSON

Instead of manually uploading a product image, you can load products directly from the local `lampamac.json` file using a SKU query parameter:

**Usage:**
```
http://localhost:5173?sku=FERROLUX-AP-101N/T
```

When a `sku` parameter is provided:
1. The app will automatically find the product data from the local JSON file
2. The product image will be loaded from the Cloudinary URL
3. The product will be ready to drag and drop onto your scene

**Benefits:**
- No need to manually upload product images
- Fast local product lookup
- No server dependency
- Easy integration with existing product catalogs

### Manual Upload

If no SKU is provided, users can still manually upload product and scene images as before.
