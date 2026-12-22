import React, { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { canSpecifyRecipient, getRecipientRoles, type TargetType } from "./chatRoles";

export interface OrgMember {
  user_id: string;
  full_name: string;
  role: string;
}

export interface WorkspaceMessageRow {
  id: string;
  organization_id: string;
  product_id: string | null;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  target_type: TargetType;
  target_role: string | null;
  target_user_id: string | null;
  body: string;
  read_by: string[];
  created_at: string;
}

interface FloatingPosition {
  right: number;
  bottom: number;
}

interface WorkspaceChatWidgetProps {
  supabase: any;
  organizationId: string;
  organizationName: string; // Comes directly from organizations.name
  productId?: string | null;
  currentUser: OrgMember;
  members: OrgMember[];
  extraRoles?: string[]; // Optional roles from church_role_assignments
}

export function WorkspaceChatWidget({
  supabase,
  organizationId,
  organizationName,
  productId = null,
  currentUser,
  members,
  extraRoles = [],
}: WorkspaceChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<WorkspaceMessageRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [popup, setPopup] = useState<{ sender: string; body: string } | null>(null);
  const [chatError, setChatError] = useState("");

  const [targetType, setTargetType] = useState<TargetType>("role");
  const [targetRole, setTargetRole] = useState<string>("");
  const [targetUserId, setTargetUserId] = useState<string>("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const positionKey = `workspace-chat-position:${organizationId}:${currentUser.user_id}`;
  const [position, setPosition] = useState<FloatingPosition>(() => {
    try {
      const saved = localStorage.getItem(positionKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          Number.isFinite(parsed?.right) &&
          Number.isFinite(parsed?.bottom)
        ) {
          return {
            right: Math.max(8, parsed.right),
            bottom: Math.max(8, parsed.bottom),
          };
        }
      }
    } catch (error) {
      console.warn("Could not restore the chat position:", error);
    }
    return { right: 20, bottom: 20 };
  });

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRight: number;
    startBottom: number;
    moved: boolean;
  } | null>(null);
  const skipToggleRef = useRef(false);
  const isTopUser = canSpecifyRecipient(currentUser.role);
  const roleOptions = useMemo(
    () => getRecipientRoles(members, extraRoles),
    [members, extraRoles]
  );

  useEffect(() => {
    try {
      localStorage.setItem(positionKey, JSON.stringify(position));
    } catch (error) {
      console.warn("Could not save the chat position:", error);
    }
  }, [position, positionKey]);

  const handleLauncherPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRight: position.right,
      startBottom: position.bottom,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleLauncherPointerMove = (
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(deltaX) + Math.abs(deltaY) < 6) return;
    drag.moved = true;

    const panelWidth =
      window.innerWidth < 640
        ? Math.min(340, window.innerWidth - 32)
        : 370;
    const panelHeight = open
      ? Math.min(460, Math.max(180, window.innerHeight - 112)) + 66
      : 56;
    setPosition({
      right: Math.min(
        Math.max(8, drag.startRight - deltaX),
        Math.max(8, window.innerWidth - (open ? panelWidth : 56) - 8),
      ),
      bottom: Math.min(
        Math.max(8, drag.startBottom - deltaY),
        Math.max(8, window.innerHeight - panelHeight - 8),
      ),
    });
  };

  const handleLauncherPointerUp = (
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    skipToggleRef.current = drag.moved;
    dragRef.current = null;
  };

  useEffect(() => {
    if (!targetRole && roleOptions.length > 0) {
      const preferred =
        roleOptions.find((r) => r.toLowerCase() !== currentUser.role.toLowerCase()) ??
        roleOptions[0];
      setTargetRole(preferred);
    }
  }, [roleOptions, currentUser.role, targetRole]);

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      try {
        const { data, error } = await supabase
          .from("workspace_messages")
          .select("*")
          .eq("organization_id", organizationId)
          .eq("product_id", productId)
          .order("created_at", { ascending: true })
          .limit(100);

        if (cancelled) return;
        if (error) {
          setChatError(`Could not load messages: ${error.message}`);
          return;
        }
        if (!data) return;
        setChatError("");
        setMessages(data);
        const unread = data.filter(
          (m: WorkspaceMessageRow) =>
            m.sender_id !== currentUser.user_id &&
            !(m.read_by ?? []).includes(currentUser.user_id)
        ).length;
        setUnreadCount(unread);
      } catch (error) {
        if (!cancelled) {
          setChatError(
            error instanceof Error
              ? `Could not load messages: ${error.message}`
              : "Could not load workspace messages.",
          );
        }
      }
    }

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [supabase, organizationId, productId, currentUser.user_id]);

  useEffect(() => {
    const channel = supabase
      .channel(`workspace-messages-${organizationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "workspace_messages",
          filter: `organization_id=eq.${organizationId}`,
        },
        (payload: { new: WorkspaceMessageRow }) => {
          const msg = payload.new;
          if (msg.product_id !== productId) return;
          const matchesMe =
            msg.sender_id === currentUser.user_id ||
            msg.target_type === "all" ||
            (msg.target_type === "role" &&
              [currentUser.role, ...extraRoles].some(
                (role) => role.toLowerCase() === msg.target_role?.toLowerCase(),
              )) ||
            (msg.target_type === "user" && msg.target_user_id === currentUser.user_id);

          if (!matchesMe) return;

          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));

          if (msg.sender_id !== currentUser.user_id && !open) {
            setUnreadCount((count) => count + 1);
            setPopup({
              sender: `${msg.sender_name} (${msg.sender_role})`,
              body: msg.body,
            });
          }
        }
      )
      .subscribe((status: string) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setChatError("Live chat connection was interrupted. Reopen the workspace to retry.");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [
    supabase,
    organizationId,
    productId,
    currentUser.user_id,
    currentUser.role,
    extraRoles,
    open,
  ]);

  useEffect(() => {
    if (!popup) return;
    const timer = setTimeout(() => setPopup(null), 5000);
    return () => clearTimeout(timer);
  }, [popup]);

  useEffect(() => {
    if (!open) return;
    setUnreadCount(0);
    setPopup(null);
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });

    supabase
      .rpc("mark_workspace_messages_read", {
        p_organization_id: organizationId,
        p_product_id: productId,
      })
      .then(({ error }: { error: { message: string } | null }) => {
        if (error) setChatError(`Could not update read status: ${error.message}`);
      })
      .catch((error: unknown) => {
        setChatError(
          error instanceof Error
            ? `Could not update read status: ${error.message}`
            : "Could not update message read status.",
        );
      });
  }, [open, messages.length, supabase, organizationId, productId]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || sending) return;

    const effectiveType: TargetType = isTopUser ? targetType : "role";
    const effectiveRole =
      effectiveType === "role"
        ? isTopUser
          ? targetRole || roleOptions[0] || "admin"
          : "admin"
        : null;
    const effectiveUserId =
      effectiveType === "user" ? targetUserId || null : null;

    setSending(true);
    setChatError("");
    try {
      const { error } = await supabase.from("workspace_messages").insert({
        organization_id: organizationId,
        product_id: productId,
        sender_id: currentUser.user_id,
        sender_name: currentUser.full_name,
        sender_role: currentUser.role,
        target_type: effectiveType,
        target_role: effectiveRole,
        target_user_id: effectiveUserId,
        body: trimmed,
        read_by: [currentUser.user_id],
      });
      if (error) throw error;
      setBody("");
    } catch (error) {
      setChatError(
        error instanceof Error ? error.message : "The message could not be sent.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed z-50 flex flex-col items-end gap-2.5"
      style={{ right: position.right, bottom: position.bottom }}
    >
      {popup && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="max-w-xs rounded-xl border border-[#DDE3DA] bg-white px-4 py-3 text-left shadow-lg transition hover:bg-[#F7F9F6] dark:border-[#263A42] dark:bg-[#18262C]"
        >
          <p className="text-[11px] font-bold text-[#0B3B45] dark:text-cyan-300">
            {popup.sender}
          </p>
          <p className="line-clamp-2 text-xs text-[#344542] dark:text-[#D1DDD9]">
            {popup.body}
          </p>
        </button>
      )}

      {open && (
        <div className="flex h-[460px] max-h-[calc(100dvh-7rem)] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#DDE3DA] bg-white shadow-2xl dark:border-[#263A42] dark:bg-[#18262C] sm:w-[370px]">
          <div className="flex items-center justify-between bg-[#0B3B45] px-4 py-3 text-white">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold leading-tight">
                {organizationName}
              </h3>
              <p className="text-[11px] text-cyan-200">
                {currentUser.full_name} · {currentUser.role}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close messages"
              className="rounded-lg p-1 hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F7F9F6] p-3 dark:bg-[#0F1B20]">
            {chatError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {chatError}
              </p>
            )}
            {messages.map((m) => {
              const isMine = m.sender_id === currentUser.user_id;
              const targetLabel =
                m.target_type === "all"
                  ? "Everyone"
                  : m.target_type === "role"
                  ? `Role: ${m.target_role}`
                  : "Direct";

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                >
                  <span className="mb-0.5 text-[10px] text-[#5B6B68] dark:text-[#9BB0AD]">
                    {isMine ? "You" : `${m.sender_name} (${m.sender_role})`} · {targetLabel}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                      isMine
                        ? "rounded-br-sm bg-[#0B3B45] text-white"
                        : "rounded-bl-sm border border-[#DDE3DA] bg-white text-[#344542] dark:border-[#263A42] dark:bg-[#18262C] dark:text-[#D1DDD9]"
                    }`}
                  >
                    {m.body}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="border-t border-[#DDE3DA] bg-white p-3 dark:border-[#263A42] dark:bg-[#18262C]"
          >
            {isTopUser && (
              <div className="mb-2 flex gap-1.5">
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as TargetType)}
                  className="rounded-lg border border-[#DDE3DA] bg-[#F7F9F6] px-2 py-1 text-[11px] text-[#0B3B45] dark:border-[#263A42] dark:bg-[#0F1B20] dark:text-cyan-200"
                >
                  <option value="role">Role</option>
                  <option value="all">All members</option>
                  <option value="user">Specific user</option>
                </select>

                {targetType === "role" && (
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    className="flex-1 rounded-lg border border-[#DDE3DA] bg-[#F7F9F6] px-2 py-1 text-[11px] text-[#344542] dark:border-[#263A42] dark:bg-[#0F1B20] dark:text-[#D1DDD9]"
                  >
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                )}

                {targetType === "user" && (
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="flex-1 rounded-lg border border-[#DDE3DA] bg-[#F7F9F6] px-2 py-1 text-[11px] text-[#344542] dark:border-[#263A42] dark:bg-[#0F1B20] dark:text-[#D1DDD9]"
                  >
                    <option value="">Select member...</option>
                    {members
                      .filter((m) => m.user_id !== currentUser.user_id)
                      .map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.full_name} ({m.role})
                        </option>
                      ))}
                  </select>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={`Message ${organizationName}...`}
                className="flex-1 rounded-full border border-[#DDE3DA] bg-[#F7F9F6] px-3.5 py-2 text-xs text-[#0B3B45] outline-none dark:border-[#263A42] dark:bg-[#0F1B20] dark:text-white"
              />
              <button
                type="submit"
                disabled={sending || !body.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B3B45] text-white disabled:opacity-50"
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        onPointerDown={handleLauncherPointerDown}
        onPointerMove={handleLauncherPointerMove}
        onPointerUp={handleLauncherPointerUp}
        onPointerCancel={handleLauncherPointerUp}
        onClick={() => {
          if (skipToggleRef.current) {
            skipToggleRef.current = false;
            return;
          }
          setOpen((prev) => !prev);
        }}
        aria-label={`Open ${organizationName} messages`}
        title="Drag to reposition chat"
        className="relative flex h-14 w-14 touch-none items-center justify-center rounded-full bg-[#0B3B45] text-white shadow-xl transition hover:scale-105"
      >
        {open ? <X size={24} /> : <MessageCircle size={24} />}
        {unreadCount > 0 && !open && (
          <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white shadow">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}