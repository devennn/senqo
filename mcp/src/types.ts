export type KnowledgeItemType = "fact" | "template" | "handoff" | "file";
export type TextKnowledgeItemType = "fact" | "template" | "handoff";

export type AttachedAgent = {
  id: string;
  profileName: string;
};

export type KnowledgeItem = {
  id: string;
  type: KnowledgeItemType;
  title: string;
  body: string;
  groupId: string;
  groupName: string;
  singleton: boolean;
  updatedAt: string;
  needsAttention: boolean;
  attachedAgents: AttachedAgent[];
  file?: { kind: "file" | "doc"; mimeType: string };
};

export type WhoamiResponse = {
  ok: true;
  workspace: { id: string; name: string };
  key: { id: string; label: string; prefix: string; expiresAt: string | null };
};

export type KnowledgeListResponse = {
  ok: true;
  items: KnowledgeItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type KnowledgeItemResponse = {
  ok: true;
  item: KnowledgeItem | null;
};

export type AgentSummary = {
  id: string;
  profileName: string;
  updatedAt: string;
  hasConnection: boolean;
};

export type AgentsListResponse = {
  ok: true;
  agents: AgentSummary[];
};

export type AgentConnection = {
  id: string;
  displayName: string;
  phoneNumber: string | null;
  mode: string;
  status: string;
};

export type AttachedKnowledge = {
  facts: { id: string; title: string; groupId: string }[];
  templates: { id: string; title: string; groupId: string }[];
  handoffTopics: { id: string; title: string; groupId: string }[];
  files: { id: string; title: string; groupId: string; kind: "file" | "doc" }[];
};

export type AgentDetail = {
  id: string;
  profileName: string;
  updatedAt: string;
  connections: AgentConnection[];
  knowledge: AttachedKnowledge;
};

export type AgentDetailResponse = {
  ok: true;
  agent: AgentDetail;
};

export type ContactListRow = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  is_test: boolean;
  metadata: Record<string, unknown> | null;
  created_at: string;
  has_conversation: boolean;
  has_task: boolean;
};

export type ContactsListResponse = {
  ok: true;
  contacts: ContactListRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type ContactDetail = ContactListRow & {
  lead: {
    status: string;
    source: string;
    created_at: string;
    updated_at: string;
  } | null;
  conversations: {
    id: string;
    title: string;
    status: string;
    handling_mode: string;
    updated_at: string;
  }[];
};

export type ContactDetailResponse = {
  ok: true;
  contact: ContactDetail;
};

export type ConversationContact = {
  firstName: string;
  lastName: string;
  phone: string;
  avatarUrl: string | null;
};

export type ConversationSummary = {
  id: string;
  title: string;
  status: string;
  handlingMode: string;
  whatsappChatId: string | null;
  labels: { id: string; name: string; source: string }[];
  updated_at: string;
  contact: ConversationContact | null;
  lastMessage: { content: string; createdAt: string; isOutbound: boolean } | null;
};

export type ConversationsListResponse = {
  ok: true;
  conversations: ConversationSummary[];
  hasMore: boolean;
  total: number;
};

export type ConversationHeader = {
  id: string;
  title: string;
  status: string;
  handlingMode: string;
  whatsappChatId: string | null;
  whatsappConnection: {
    id: string;
    displayName: string;
    phoneNumber: string | null;
    mode: string;
  } | null;
  labels: { id: string; name: string; source: string }[];
  contact: ConversationContact | null;
};

export type ConversationMessage = {
  id: string;
  role: string;
  content: string;
  created_at: string;
  metadata: Record<string, unknown> | null;
  outgoing_sender_type: "ai_agent" | "human" | null;
  whatsapp_sender_chat_id: string | null;
  whatsapp_sender_name: string | null;
  media: Record<string, unknown> | null;
};

export type ConversationDetailResponse = {
  ok: true;
  conversation: ConversationHeader;
  messages: ConversationMessage[];
  hasMoreOlderMessages: boolean;
};

export type OkResponse = { ok: true };
