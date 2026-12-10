"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useStudentStore } from "@/stores/student.store";

function readBookPlayerId(storageKey: string): string {
  if (typeof window === "undefined") return "";
  const saved = localStorage.getItem(storageKey) || "";
  return saved === "anonymous" || saved === "guest" ? "" : saved;
}

function isStudentRole(
  roles: { name?: string | null }[] | undefined | null,
): boolean {
  return (
    roles?.some((r) => r.name?.toUpperCase() === "STUDENT") === true
  );
}

type UseBookPlayerIdOptions = {
  storageKey: string;
  reloadFlagKey: string;
  onReloadClear?: () => void;
};

/**
 * Quản lý ID người chơi cho màn game: ưu tiên tài khoản đã đăng nhập (Mã HV),
 * rồi session học sinh toàn cục, cuối cùng mới hỏi modal / localStorage theo sách.
 */
export function useBookPlayerId({
  storageKey,
  reloadFlagKey,
  onReloadClear,
}: UseBookPlayerIdOptions) {
  const { data: session, status: authStatus } = useSession();
  const studentSession = useStudentStore((s) => s.session);
  void reloadFlagKey;
  void onReloadClear;

  const authUsername = session?.user?.username?.trim() || "";
  const isLoggedInStudent =
    authStatus === "authenticated" &&
    Boolean(authUsername) &&
    isStudentRole(session?.user?.roles);

  const [playerId, setPlayerId] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    const globalId = useStudentStore.getState().session?.playerId;
    return globalId || readBookPlayerId(storageKey) || "";
  });

  const [showIdModal, setShowIdModal] = useState(false);

  useEffect(() => {
    // Chờ NextAuth hydrate — tránh flash modal khi cookie đăng nhập vẫn còn.
    if (authStatus === "loading") {
      setShowIdModal(false);
      return;
    }

    if (studentSession?.playerId) {
      setPlayerId(studentSession.playerId);
      localStorage.setItem(storageKey, studentSession.playerId);
      setShowIdModal(false);
      return;
    }

    // Đã đăng nhập HV: dùng Mã HV ngay, AuthHydrator sẽ verify / gắn session.
    if (isLoggedInStudent && authUsername) {
      setPlayerId(authUsername);
      localStorage.setItem(storageKey, authUsername);
      setShowIdModal(false);
      return;
    }

    const saved = readBookPlayerId(storageKey);
    if (saved) {
      setPlayerId(saved);
      setShowIdModal(false);
    } else {
      setPlayerId("");
      setShowIdModal(true);
    }
  }, [
    studentSession,
    storageKey,
    authStatus,
    isLoggedInStudent,
    authUsername,
  ]);

  const handlePlayerIdSubmit = useCallback(
    (id: string) => {
      setPlayerId(id);
      localStorage.setItem(storageKey, id);
      setShowIdModal(false);
    },
    [storageKey],
  );

  const handlePlayerIdSkip = useCallback(() => {
    setPlayerId("anonymous");
    localStorage.setItem(storageKey, "anonymous");
    setShowIdModal(false);
  }, [storageKey]);

  return {
    playerId,
    showIdModal,
    handlePlayerIdSubmit,
    handlePlayerIdSkip,
    setShowIdModal,
  };
}
