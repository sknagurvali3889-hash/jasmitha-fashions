# Jasmitha Fashions

Jasmitha Fashions is now a multi-page boutique storefront with:

- customer registration and login
- mobile OTP verification on signup
- forgot password with OTP
- account editing
- OTP confirmation before changing email or mobile
- cart flow
- checkout and order placement
- cash on delivery checkout
- optional Razorpay backend integration ready for later activation
- user order history
- admin login and dashboard
- add, edit, delete, discount, and availability controls for products
- up to 5 cloud-hosted images per product
- admin order management
- discounted products highlighted automatically in the storefront
- two seeded starter products with images

## Admin account

The backend seeds this admin account automatically if it does not exist:

- Email: `admin@jasmithafashions.com`
- Password: `Admin@123`

Change these values in your environment before production deployment.

## Local run

1. Create `backend/.env` from `backend/.env.example`.
2. Paste your real MongoDB Atlas connection string into `MONGODB_URI`.
3. In `backend`, install dependencies.
4. Start the server with `npm start`.
5. Open `http://localhost:5000`.

## Razorpay setup

1. Create a Razorpay account and copy your test keys from the dashboard.
2. Add these values to `backend/.env`:
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - optional: `RAZORPAY_CHECKOUT_SECONDS=900`
3. Restart the backend.
4. The backend payment flow is ready, but the cart UI is currently left in "coming soon" mode until you want to turn online payments on.

The backend already creates the Razorpay order on the server, verifies the returned signature on the backend, and only then creates the final customer order. When you want to enable it in the UI, the backend pieces are already in place.

## Important production notes

- Replace `JWT_SECRET` with a strong secret.
- Replace the default admin password.
- Rotate any MongoDB or Twilio secrets that were ever shared during local setup.
- Set `MONGODB_URI` to your real Atlas or production database.
- For real mobile OTP in production, configure Twilio Verify using `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID`.
- In local development, the app can fall back to dev OTP mode and show the OTP in the UI for testing.
- In production, set `ALLOW_DEV_OTP_FALLBACK=false` so OTP never appears on screen if Twilio is missing or misconfigured.
- For laptop image uploads in admin, configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
- Each product can now store up to 5 image URLs, with the first image used as the main storefront image.
- Product records stay lightweight because MongoDB stores image URLs only, while Cloudinary stores the actual files.
- For future Razorpay online payments, add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- The current cart UI stays on Cash on Delivery and shows online payment as coming soon by design.
- The admin dashboard supports either an image URL or direct file upload.
- Direct uploads are stored under `/uploads` in the app. This is fine for local use or a VPS. For managed cloud hosting, use a media CDN URL.
- If you want a hosted image service, the current code still supports Cloudinary env vars, but it is not required.

## Render deployment

This repo now includes [render.yaml](C:/Users/Dell%20Latitude/Desktop/jasmitha-fashions/render.yaml) for a Render web service.

Recommended Render setup:

1. Push this project to GitHub.
2. In Render, create a new Blueprint or Web Service from the repo.
3. Set these environment variables in Render:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `ALLOWED_ORIGIN`
   - `ADMIN_PASSWORD`
   - optional: `TWILIO_ACCOUNT_SID`
   - optional: `TWILIO_AUTH_TOKEN`
   - optional: `TWILIO_VERIFY_SERVICE_SID`
   - `ALLOW_DEV_OTP_FALLBACK=false`
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - optional for later payments: `RAZORPAY_KEY_ID`
   - optional for later payments: `RAZORPAY_KEY_SECRET`
4. Deploy the service.

Set `ALLOWED_ORIGIN` to your real frontend site URL, for example `https://your-store.onrender.com`. For local development, the backend still allows `http://localhost` origins automatically.

Important Render note:

- Render free web services use an ephemeral filesystem by default. That means uploaded files in `/uploads` will be lost on restart or redeploy.
- With Cloudinary configured, admin laptop uploads are sent to Cloudinary first, so Render's temporary filesystem is no longer a problem for product images.
- If you want uploaded files to persist on Render, attach a persistent disk. Render documents that persistent disks preserve data under the chosen mount path, while the rest of the filesystem is ephemeral: [Persistent Disks](https://render.com/docs/disks).

Render docs used:

- [Web Services](https://render.com/docs/web-services)
- [Deploying on Render](https://render.com/docs/deploys)
- [Blueprint YAML Reference](https://render.com/docs/blueprint-spec)

## Main pages

- `/` storefront landing page
- `/login.html` customer login
- `/register.html` customer registration
- `/user_home.html` shop page
- `/cart.html` cart
- `/account.html` customer account
- `/admin.html` admin dashboard
