export interface ApiParam {
  name: string;
  type: string;
  requirement: 'Required' | 'Optional' | 'Path' | 'Query';
  description: string;
}

export interface ApiErrorResponse {
  status: number;
  description: string;
}

export interface ApiEndpointDoc {
  id: string;
  group: 'Wallet' | 'Sender IDs' | 'Messages';
  method: string;
  path: string;
  summary: string;
  description: string;
  requestParams?: ApiParam[];
  responseParams: ApiParam[];
  requestBody?: string;
  status: number;
  response: string;
  errors: ApiErrorResponse[];
  // No API key needed (and no { status, message, data } envelope).
  public?: boolean;
}

// `process.env` isn't a real global in a Vite-bundled browser app (that's a webpack/CRA
// convention) - `import.meta.env.PROD` is Vite's own build-mode flag and is what
// api/client.ts already uses for the live API base URL, so this matches that pattern.
export function apiBaseUrl() {
  return import.meta.env.PROD ? 'https://api.flocktext.com/api' : 'https://apiuat.flocktext.com/api';
}

export const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
};

export function endpointKey(e: Pick<ApiEndpointDoc, 'method' | 'path'>) {
  return `${e.method} ${e.path}`;
}

export function statusBadgeVariant(status: number): 'success' | 'destructive' {
  return status < 400 ? 'success' : 'destructive';
}

export const API_ENDPOINTS: ApiEndpointDoc[] = [
  {
    id: 'wallet-balance',
    group: 'Wallet',
    method: 'GET',
    path: '/v1/wallet/balance',
    summary: 'Get wallet balance',
    description: 'Returns the organization’s current SMS credit balance. Rate limited to 100 requests / 15 minutes per organization.',
    responseParams: [{ name: 'creditsBalance', type: 'integer', requirement: 'Optional', description: 'Current SMS credit balance.' }],
    status: 200,
    response: `{
  "status": "success",
  "message": "Wallet balance retrieved successfully.",
  "data": {
    "creditsBalance": 1240
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 403, description: 'This account has been suspended.' },
      { status: 429, description: 'Rate limit exceeded.' },
    ],
  },
  {
    id: 'packages-list',
    group: 'Wallet',
    method: 'GET',
    path: '/public/packages',
    public: true,
    summary: 'List credit packages',
    description: 'Lists the SMS credit packages you can buy. No API key needed, and the response is a plain array without the usual envelope.',
    responseParams: [
      { name: 'ghs', type: 'number', requirement: 'Optional', description: 'Package price. Send this value to the top-up endpoint.' },
      { name: 'credits', type: 'integer', requirement: 'Optional', description: 'SMS credits in the package.' },
      { name: 'label', type: 'string', requirement: 'Optional', description: 'Package name.' },
      { name: 'badge', type: 'string', requirement: 'Optional', description: 'Promotional tag, or an empty string.' },
    ],
    status: 200,
    response: `[
  { "ghs": 50, "credits": 1000, "label": "Starter", "badge": "" }
]`,
    errors: [],
  },
  {
    id: 'wallet-topup',
    group: 'Wallet',
    method: 'POST',
    path: '/v1/wallet/topup',
    summary: 'Buy a credit package',
    description:
      'Starts a package purchase. Send redirect: true and open the returned authorization_url to pay. A payment processing fee is added to the package price. Rate limited to 100 requests / 15 minutes per organization.',
    requestParams: [
      { name: 'ghs', type: 'number', requirement: 'Required', description: 'Must match the price of an active package.' },
      { name: 'redirect', type: 'boolean', requirement: 'Required', description: 'Send true to get a hosted checkout URL.' },
      { name: 'callbackUrl', type: 'string', requirement: 'Optional', description: 'Where the payer is sent after checkout.' },
    ],
    responseParams: [
      { name: 'mode', type: 'string', requirement: 'Optional', description: '"checkout" when payment is required.' },
      { name: 'reference', type: 'string', requirement: 'Optional', description: 'Pass this to the verify endpoint.' },
      { name: 'amountGHS', type: 'number', requirement: 'Optional', description: 'Amount charged, including the processing fee.' },
      { name: 'packageGhs', type: 'number', requirement: 'Optional', description: 'The package price.' },
      { name: 'authorization_url', type: 'string', requirement: 'Optional', description: 'Checkout page to send the payer to.' },
    ],
    requestBody: `{
  "ghs": 50,
  "redirect": true,
  "callbackUrl": "https://example.com/payment-done"
}`,
    status: 200,
    response: `{
  "status": "success",
  "message": "Top-up initialized successfully.",
  "data": {
    "mode": "checkout",
    "reference": "FLK-3f0c2b9e-6a1d-4c7e-9b52-8d4e1f0a7c33",
    "amountGHS": 51,
    "packageGhs": 50,
    "authorization_url": "https://checkout.paystack.com/xxxxxxxx"
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 422, description: 'Choose a valid credit package.' },
      { status: 429, description: 'Rate limit exceeded.' },
    ],
  },
  {
    id: 'wallet-topup-verify',
    group: 'Wallet',
    method: 'GET',
    path: '/v1/wallet/topup/verify/{reference}',
    summary: 'Verify a purchase',
    description: 'Call after the payer returns from checkout. Adds the credits if payment succeeded. Safe to call more than once.',
    requestParams: [{ name: 'reference', type: 'string', requirement: 'Path', description: 'The reference from the top-up response.' }],
    responseParams: [{ name: 'creditsBalance', type: 'integer', requirement: 'Optional', description: 'SMS credit balance after the purchase.' }],
    status: 200,
    response: `{
  "status": "success",
  "message": "Top-up verified successfully.",
  "data": {
    "creditsBalance": 2240
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 402, description: 'Payment was not successful; no credits added.' },
      { status: 403, description: 'The reference belongs to a different organization.' },
      { status: 429, description: 'Rate limit exceeded.' },
    ],
  },
  {
    id: 'sender-ids-list',
    group: 'Sender IDs',
    method: 'GET',
    path: '/v1/sender-ids',
    summary: 'List sender IDs',
    description: 'Lists every sender ID registered on your organization and its approval status.',
    responseParams: [
      { name: 'id', type: 'string', requirement: 'Optional', description: 'Sender ID record ID.' },
      { name: 'senderId', type: 'string', requirement: 'Optional', description: 'The registered sender name.' },
      { name: 'status', type: 'string', requirement: 'Optional', description: 'One of pending_review, processing, approved, rejected.' },
      { name: 'isPrimary', type: 'boolean', requirement: 'Optional', description: 'Whether this is the default sender ID for sends.' },
      { name: 'purpose', type: 'string', requirement: 'Optional', description: 'Free-text note on what this sender ID is used for.' },
    ],
    status: 200,
    response: `{
  "status": "success",
  "message": "Sender IDs retrieved successfully.",
  "data": [
    {
      "id": "665f1c2e9b1d4a0012a3f8d1",
      "senderId": "StPaulsChurch",
      "status": "approved",
      "isPrimary": true,
      "purpose": "General church announcements"
    },
    {
      "id": "665f1c2e9b1d4a0012a3f8d2",
      "senderId": "STPAULEVENTS",
      "status": "pending_review",
      "isPrimary": false,
      "purpose": "Event reminders"
    }
  ]
}`,
    errors: [{ status: 401, description: 'Invalid or missing API key.' }],
  },
  {
    id: 'sender-ids-create',
    group: 'Sender IDs',
    method: 'POST',
    path: '/v1/sender-ids',
    summary: 'Register a new sender ID',
    description: 'Registers a new sender ID. It’s created in "pending_review" status — an admin must approve it before it can be used to send.',
    requestParams: [
      { name: 'senderId', type: 'string', requirement: 'Required', description: '3–11 characters.' },
      { name: 'purpose', type: 'string', requirement: 'Optional', description: 'What this sender ID will be used for.' },
    ],
    responseParams: [
      { name: 'id', type: 'string', requirement: 'Optional', description: 'Sender ID record ID.' },
      { name: 'senderId', type: 'string', requirement: 'Optional', description: 'The registered sender name.' },
      { name: 'status', type: 'string', requirement: 'Optional', description: 'Always "pending_review" on creation.' },
      { name: 'isPrimary', type: 'boolean', requirement: 'Optional', description: 'True if this is the organization’s first sender ID.' },
      { name: 'purpose', type: 'string', requirement: 'Optional', description: 'Echoes the submitted purpose.' },
    ],
    requestBody: `{
  "senderId": "StPaulsChurch",
  "purpose": "General church announcements"
}`,
    status: 201,
    response: `{
  "status": "success",
  "message": "Sender ID created successfully.",
  "data": {
    "id": "665f1c2e9b1d4a0012a3f8d1",
    "senderId": "StPaulsChurch",
    "status": "pending_review",
    "isPrimary": true,
    "purpose": "General church announcements"
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 422, description: 'senderId is required.' },
    ],
  },
  {
    id: 'sender-ids-delete',
    group: 'Sender IDs',
    method: 'DELETE',
    path: '/v1/sender-ids/{id}',
    summary: 'Delete a sender ID',
    description:
      'Removes a sender ID. An approved sender ID cannot be removed. If the removed ID was primary, the next remaining one becomes primary.',
    requestParams: [{ name: 'id', type: 'string', requirement: 'Path', description: 'The sender ID record’s ID (from the list/create response).' }],
    responseParams: [
      { name: 'id', type: 'string', requirement: 'Optional', description: 'Organization ID.' },
      { name: 'creditsBalance', type: 'integer', requirement: 'Optional', description: 'Current SMS credit balance.' },
      { name: 'senderIds', type: 'array', requirement: 'Optional', description: 'Remaining sender IDs after the removal.' },
    ],
    status: 200,
    response: `{
  "status": "success",
  "message": "Sender ID deleted successfully.",
  "data": {
    "id": "665f1c2e9b1d4a0012a3f8c7",
    "churchName": "St. Paul's Church",
    "creditsBalance": 1240,
    "senderIds": [
      {
        "id": "665f1c2e9b1d4a0012a3f8d2",
        "senderId": "STPAULEVENTS",
        "status": "pending_review",
        "isPrimary": true,
        "purpose": "Event reminders"
      }
    ]
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 404, description: 'Sender ID not found.' },
      { status: 422, description: 'An approved sender ID cannot be removed.' },
    ],
  },
  {
    id: 'messages-send',
    group: 'Messages',
    method: 'POST',
    path: '/v1/messages/send',
    summary: 'Send a message immediately',
    description: 'Sends an SMS to an explicit list of recipients. Debits wallet credits (segments × recipient count) and dispatches via the configured SMS provider.',
    requestParams: [
      { name: 'recipients', type: 'object[]', requirement: 'Required', description: 'Array of { phone, name? }. Max 1000 per request. Duplicate phone numbers are deduplicated.' },
      { name: 'message', type: 'string', requirement: 'Required', description: 'Message text.' },
      { name: 'sender_id', type: 'string', requirement: 'Optional', description: 'Defaults to the organization’s primary approved sender ID.' },
    ],
    responseParams: [
      { name: 'id', type: 'string', requirement: 'Optional', description: 'The created message’s ID.' },
      { name: 'stats', type: 'object', requirement: 'Optional', description: 'total / delivered / failed / pending counts.' },
      { name: 'creditCost', type: 'integer', requirement: 'Optional', description: 'Credits debited for this send.' },
      { name: 'creditsBalance', type: 'integer', requirement: 'Optional', description: 'Remaining balance after this send.' },
    ],
    requestBody: `{
  "recipients": [
    { "phone": "+233241234567", "name": "Kwame" },
    { "phone": "+233551234567" }
  ],
  "message": "Service starts at 9am this Sunday!"
}`,
    status: 201,
    response: `{
  "status": "success",
  "message": "Message sent successfully.",
  "data": {
    "id": "665f1c2e9b1d4a0012a3f8f0",
    "stats": { "total": 2, "delivered": 0, "failed": 0, "pending": 2 },
    "creditCost": 2,
    "creditsBalance": 1112
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 402, description: 'Not enough wallet credits for this send.' },
      { status: 422, description: 'Missing message, no recipients, or an invalid recipient phone number.' },
    ],
  },
  {
    id: 'messages-status',
    group: 'Messages',
    method: 'GET',
    path: '/v1/messages/{id}/status',
    summary: 'Get the status of a sent message',
    description:
      'Returns delivery status for a message previously created via POST /v1/messages/send, including a per-recipient breakdown so you can match results back to the phone numbers you sent to.',
    requestParams: [{ name: 'id', type: 'string', requirement: 'Path', description: 'The message ID, from the send response.' }],
    responseParams: [
      { name: 'id', type: 'string', requirement: 'Optional', description: 'The message’s ID.' },
      { name: 'status', type: 'string', requirement: 'Optional', description: 'sent, scheduled, or cancelled - the message’s own lifecycle state, not delivery outcome.' },
      { name: 'stats', type: 'object', requirement: 'Optional', description: 'total / delivered / failed / pending / rejected counts.' },
      { name: 'recipients', type: 'object[]', requirement: 'Optional', description: 'Array of { phone, name, status, reason, deliveredAt } - one entry per recipient.' },
    ],
    status: 200,
    response: `{
  "status": "success",
  "message": "Message status retrieved successfully.",
  "data": {
    "id": "665f1c2e9b1d4a0012a3f8f0",
    "status": "sent",
    "stats": { "total": 2, "delivered": 1, "failed": 0, "pending": 1, "rejected": 0 },
    "recipients": [
      {
        "phone": "+233241234567",
        "name": "Kwame",
        "status": "delivered",
        "reason": null,
        "deliveredAt": "2026-08-12T09:03:11.000Z"
      },
      {
        "phone": "+233551234567",
        "name": null,
        "status": "pending",
        "reason": null,
        "deliveredAt": null
      }
    ]
  }
}`,
    errors: [
      { status: 401, description: 'Invalid or missing API key.' },
      { status: 404, description: 'Message not found.' },
    ],
  },
];
