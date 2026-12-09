export type WhatsAppDeliveryStatus = "accepted" | "sent" | "delivered" | "read" | "failed";

export interface WhatsAppTemplateParameter {
  type: "text" | "currency" | "date_time" | "image" | "document";
  text?: string;
  [key: string]: unknown;
}

export interface WhatsAppTemplateComponent {
  type: "header" | "body" | "button";
  sub_type?: string;
  index?: string;
  parameters: WhatsAppTemplateParameter[];
}

export interface WhatsAppTemplatePayload {
  name: string;
  language: {
    code: string;
  };
  components?: WhatsAppTemplateComponent[];
}

export interface WhatsAppTextMessagePayload {
  preview_url?: boolean;
  body: string;
}

export interface SendWhatsAppMessageOptions {
  to: string;
  type: "template" | "text";
  template?: WhatsAppTemplatePayload;
  text?: WhatsAppTextMessagePayload;
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  status?: WhatsAppDeliveryStatus;
  deliveryStage?: "queued_with_meta" | "delivered" | "failed";
  contacts?: Array<{ input: string; wa_id: string }>;
  error?: string;
  errorCode?: number;
}

export interface MetaStatusError {
  code: number;
  title: string;
  message?: string;
  error_data?: {
    details?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface WebhookIncomingMessage {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: {
    body: string;
  };
  [key: string]: unknown;
}

export interface WebhookStatusUpdate {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: string;
  recipient_id: string;
  conversation?: {
    id: string;
    expiration_timestamp?: string;
    origin?: {
      type: string;
    };
  };
  pricing?: {
    billable: boolean;
    pricing_model: string;
    category: string;
  };
  errors?: MetaStatusError[];
}

export interface TrackedWhatsAppMessage {
  messageId: string;
  recipientPhone: string;
  type: "template" | "text";
  templateName?: string | null;
  templateLanguage?: string | null;
  status: WhatsAppDeliveryStatus;
  statusHistory: Array<{
    status: WhatsAppDeliveryStatus;
    timestamp: string;
    details?: string;
    error?: {
      code: number;
      title: string;
      message?: string;
      details?: string;
    } | null;
  }>;
  error?: {
    code: number;
    title: string;
    message?: string;
    details?: string;
  } | null;
  metaAcceptedAt?: unknown;
  sentAt?: unknown;
  deliveredAt?: unknown;
  readAt?: unknown;
  failedAt?: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}
