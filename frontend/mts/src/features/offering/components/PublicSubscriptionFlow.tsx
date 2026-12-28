import { useRef, useState, type ReactNode } from "react";
import { ReadState } from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { MtsApiError } from "@/shared/api/client";
import { getAccount } from "@/features/account/api/account";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  acknowledgeDisclosure,
  reasonMessage,
  subscriptionError,
} from "../api/subscriptions";
import type { getPublicOffering } from "../api/publicOfferings";
import ReadinessPage from "./ReadinessPage";
import SubscriptionTicket from "./SubscriptionTicket";
import type { Acknowledgement } from "../hooks/offeringContext";

type Offering = Awaited<ReturnType<typeof getPublicOffering>>;

const requiredRisks = [
  [
    "principal",
    "원금 손실 위험",
    "사업 성과에 따라 투자원금의 일부 또는 전부를 잃을 수 있어요.",
  ],
  [
    "distribution",
    "사업 성과와 분배의 불확실성",
    "사업 성과에 따라 분배금이 달라져요. 확정 수익률이 없으며 분배금은 0원일 수 있어요.",
  ],
  [
    "liquidity",
    "중도 매도·환금성 위험",
    "거래가 시작돼도 매수자가 없으면 원하는 시점이나 가격에 팔기 어려워요.",
  ],
] satisfies [string, string, string][];

type ReadinessDocument = {
  opened: boolean;
  serverReady: boolean;
  previewOnly: boolean;
  details: ReactNode;
  onOpen: () => void;
};

export default function PublicSubscriptionFlow({
  offering,
  issuer,
  open,
  onClose,
  onViewHistory,
  onLogin,
  onRefreshDisclosure,
  document,
  guided,
}: {
  offering: Offering;
  issuer?: string;
  open: boolean;
  onClose: () => void;
  onViewHistory: (subscriptionId: string) => void;
  onLogin: () => void;
  onRefreshDisclosure: () => void;
  document: ReadinessDocument;
  guided: boolean;
}) {
  const { session, handleSessionError } = useAuth();
  const account = useMtsRead(["account"], getAccount, open);
  const inFlight = useRef(false);
  const [initialAckKey] = useState(() => crypto.randomUUID());
  const ackKey = useRef(initialAckKey);
  const [proof, setProof] = useState<{
    acknowledgmentId: string;
    accountId: string;
    acknowledgement: Acknowledgement;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [versionChanged, setVersionChanged] = useState(false);

  async function confirmDisclosure(acknowledgement: Acknowledgement) {
    if (
      !session ||
      !account.data ||
      !document.serverReady ||
      !acknowledgement.read ||
      acknowledgement.doc !== String(offering.disclosureVersion) ||
      inFlight.current
    )
      return;
    const accountId = account.data.accountId;
    inFlight.current = true;
    setBusy(true);
    setMessages([]);
    try {
      const result = await acknowledgeDisclosure(
        session.accessToken,
        offering.offeringId,
        ackKey.current,
        {
          accountId,
          disclosureVersion: offering.disclosureVersion,
        },
      );
      ackKey.current = crypto.randomUUID();
      if (result.eligible)
        setProof({
          acknowledgmentId: result.acknowledgmentId,
          accountId,
          acknowledgement,
        });
      else
        setMessages(
          result.reasonCodes.length
            ? result.reasonCodes.map(reasonMessage)
            : ["청약 자격 조건을 충족하지 못했어요."],
        );
    } catch (error) {
      handleSessionError(session, error);
      if (error instanceof MtsApiError && error.code === "OFFER-004")
        setVersionChanged(true);
      setMessages([subscriptionError(error, false)]);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  if (proof) {
    return (
      <SubscriptionTicket
        item={{
          name: offering.title,
          issuer: issuer ?? "",
          unitPrice: BigInt(offering.unitPrice),
          unitLabel: "좌",
          minUnits: BigInt(1),
        }}
        acknowledgement={proof.acknowledgement}
        live={{ offering, initialProof: proof, onLogin, onRefreshDisclosure }}
        open={open}
        guided={guided}
        onClose={onClose}
        onViewHistory={onViewHistory}
      />
    );
  }
  if (!open || !session) return null;

  const feedback = messages.length > 0 && (
    <div className="sub-limit" role="alert">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );

  const riskSummary = offering.riskSummary;
  const risks: [string, string, string][] = riskSummary
    ? [...requiredRisks, ["project", "이 사업의 주요 위험", riskSummary]]
    : requiredRisks;

  return (
    <ReadinessPage
      name={offering.title}
      prospectus={{
        title: "투자설명서",
        version: String(offering.disclosureVersion),
        versionLabel: `공시 버전 ${offering.disclosureVersion}`,
      }}
      risks={risks}
      document={document}
      guided={guided}
      onBack={onClose}
      backDisabled={busy}
      nextDisabled={
        !account.data ||
        account.isError ||
        !document.serverReady ||
        busy ||
        versionChanged
      }
      nextLabel={busy ? "청약 자격 확인 중…" : undefined}
      notice={
        <>
          {document.previewOnly && (
            <p role="status" className="biz-ready-note">
              시연용 PDF를 열었어요. 청약을 진행하려면 서버의 투자설명서를
              확인해야 해요.
            </p>
          )}
          {account.isPending || account.isError ? (
            <ReadState
              pending={account.isPending}
              error={account.error}
              onLogin={onLogin}
              onRetry={() => void account.refetch()}
              missing="내 계좌를 찾을 수 없어요."
            />
          ) : (
            !account.data && (
              <p role="alert" className="biz-ready-note">
                모의 증권계좌를 개설한 뒤 청약할 수 있어요.
              </p>
            )
          )}
          {versionChanged && (
            <button
              className="ticket-submit"
              type="button"
              onClick={onRefreshDisclosure}
            >
              최신 설명서 다시 조회
            </button>
          )}
          {feedback}
        </>
      }
      onNext={(value) => void confirmDisclosure(value)}
    />
  );
}
