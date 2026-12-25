# SmartInterestX

SmartInterestX is a web-based personal lending and borrowing tracker based on the supplied product roadmap. It manages borrower/lender contacts, money given or taken, simple-interest calculations, repayments, due-date reminders, and data export.

This is a **MERN-only implementation**: MongoDB, Express.js, React.js, and Node.js. It does not use Flutter, Firebase, Firestore, Hive, or SQLite.

## Roadmap features

- **Contacts:** Create, edit, search, export, and delete borrower/lender contacts. A contact with recorded transactions cannot be deleted.
- **Transactions:** Track money given or taken, principal, annual rate, start/due dates, notes, and repayment status. Review transaction details, repayment history, filters, sorting, and pagination.
- **Interest:** The calculator supports simple interest and daily, monthly, or yearly compounding. Stored lending transactions accrue simple interest.
- **Payments:** Record amount, date, and mode; optionally attach a JPG, PNG, WEBP, or PDF receipt (maximum 5 MB).
- **Reminders:** Dashboard shows overdue transactions and transactions due within seven days. Browser notifications can announce due items and successful repayments while the web app is open.
- **Dashboard:** MongoDB-backed totals for given/taken principal, accrued interest, repayments, contacts, and transactions requiring attention, with monthly interest and repayment trends.
- **Export and backup:** Download contacts, transactions, and payments as CSV or print tables, borrower statements, and payment receipts to PDF; download or merge-restore MongoDB JSON backups (admin only).
- **Authentication:** Register or sign in; Express issues a JWT for protected APIs. Users can update their profile and password.
- **Experience:** Responsive light/dark themes and an in-app help chatbot for common workflows.

## Stack and architecture

```text
client/                 React + Vite web client
  src/App.jsx           Sign-in, dashboard, contact/transaction/payment workflows
  src/api.js            Axios client and JWT handling
  src/styles.css        Responsive web UI
server/                 Node.js + Express API
  middleware/auth.js    JWT authentication
  middleware/error.js   API error responses
  models/               Mongoose User, Contact, Transaction, Payment models
  routes/api.js         Authenticated REST endpoints and simple-interest logic
  uploads/              Local payment-proof files (not committed)
```

## Requirements

- Node.js 18+
- MongoDB Community Server running locally, or a MongoDB Atlas cluster

## Setup on Windows

Open PowerShell in the project directory:

```powershell
cd .\server
npm install
Copy-Item .env.example .env
```

Edit `server\.env`:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/smartinterestx
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:3000
ADMIN_NAME=SmartInterestX Admin
ADMIN_EMAIL=admin@smartinterestx.com
ADMIN_PASSWORD=choose-a-strong-password
```

Then install the frontend dependencies:

```powershell
cd ..\client
npm install
```

### MongoDB options

**Local MongoDB:** Install MongoDB Community Server for Windows and start its MongoDB service. MongoDB Compass is optional. Keep the local `MONGODB_URI` shown above.

**MongoDB Atlas:** Create a cluster and database user, allow your current IP in Atlas Network Access, and copy the Node.js connection URI into `MONGODB_URI`. Use the `smartinterestx` database name, URL-encode reserved characters in the password, and keep real credentials only in `.env`.

On the first server start with an empty users collection, the API creates the admin account from `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. If the users collection already has a user, changing those environment values does not replace that account.

## Run

Use two PowerShell terminals from the project directory:

```powershell
# Terminal 1
cd .\server
npm run dev
```

```powershell
# Terminal 2
cd .\client
npm run dev
```

Open `http://localhost:3000`. The client proxies `/api` to Express on port 5000. To verify MongoDB, open `http://localhost:5000/api/health`; a connected database reports `"mongodb": true`.

Local first-run credentials (unless overridden before the first server start):

- Email: `admin@smartinterestx.com`
- Password: `admin123`

Change the default password and `JWT_SECRET` before exposing the app to the internet.

## API

All endpoints other than health and login require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | API and MongoDB status |
| POST | `/api/auth/login` | Sign in and receive JWT |
| POST | `/api/auth/register` | Create a staff account |
| GET | `/api/auth/me` | Validate JWT and return current user |
| PUT | `/api/auth/profile` | Update profile and optionally password |
| GET | `/api/dashboard` | Database-backed summary and due reminders |
| GET/POST | `/api/contacts` | List/create contacts |
| PUT/DELETE | `/api/contacts/:id` | Edit/delete contacts |
| GET/POST | `/api/transactions` | List/create given/taken transactions |
| PUT/DELETE | `/api/transactions/:id` | Edit/delete transactions |
| GET/POST | `/api/payments` | List/record repayments (multipart proof upload supported) |
| GET | `/api/proofs/:filename` | Retrieve a saved proof file (JWT required) |
| POST | `/api/calculator` | Calculate simple interest for a date range |
| GET | `/api/backup` | Download JSON data backup |
| POST | `/api/restore` | Merge a JSON backup (admin only) |

## Validation

Build the client and syntax-check the API:

```powershell
cd .\client
npm run build
cd ..\server
node --check .\server.js
node --check .\routes\api.js
```

Then verify the main workflow in the web app: register or sign in, add a borrower/lender contact, create a given/taken transaction, view transaction details, calculate simple and compound interest, record payments, and download CSV/JSON exports. Contact statements and payment receipts open the browser print dialog, where they can be saved as PDF. Try invalid rates, amounts, dates, unsupported proof files, and deleting contacts/transactions that still have dependent records.

## Known limitations

- Browser notifications are client-side reminders; they require browser permission and the app to be open.
- Payment proof files are stored in `server/uploads`; they are not cloud-backed and are not included in the JSON database backup.
- Dashboard history is based on current transaction records, not a full financial-period analytics engine.
- This is a single-workspace demo: data is shared by authenticated users rather than isolated per account.

## Code0 development log

The supplied evaluation asks for Code0 usage to be documented. Record 3–5 activities after performing them with the Code0 VS Code extension, including what it suggested, what you independently verified, and the outcome. Do not claim Code0 work that you did not perform. Example activities to carry out and then document:

1. Ask Code0 to explain the Mongoose contact/transaction/payment relationships; verify them against the schemas and API responses.
2. Ask Code0 to review the simple-interest date calculation; verify the result against a hand-calculated date range and a zero-rate case.
3. Ask Code0 to inspect JWT protection; verify unauthenticated data requests return HTTP 401 and valid sign-in succeeds.
4. Ask Code0 to review the proof upload flow; test allowed file types and the 5 MB limit.
5. Ask Code0 to help review the React workflows; independently run the production build and complete the create/edit/payment/export flow.
