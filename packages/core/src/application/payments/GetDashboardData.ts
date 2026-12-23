import { Payment } from "../../domain/entities/Payment";
import { Session } from "../../domain/entities/Session";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { collectedBetween } from "../../domain/services/collected";

export class GetDashboardData {
  constructor(
    private readonly paymentRepo: PaymentRepository,
    private readonly sessionRepo: SessionRepository,
  ) {}

  async execute(now: Date = new Date()): Promise<DashboardData> {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    const todaySessions = (await this.sessionRepo.findByDateRange(todayStart, todayEnd))
      .filter((s) => s.status !== SessionStatus.CANCELLED)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    const pendingPayments = await this.paymentRepo.findPending();

    // Counted by when the money came in, like the financial report: paying an older charge today counts today.
    const totalCollectedToday = collectedBetween(await this.paymentRepo.findAll(), todayStart, todayEnd);

    return {
      todaySessionsCount: todaySessions.length,
      pendingPaymentsCount: pendingPayments.length,
      pendingTotal: pendingPayments.reduce((sum, p) => sum + p.amount, 0),
      totalCollectedToday,
      todaySessions,
      pendingPayments,
    };
  }
}

export interface DashboardData {
  todaySessionsCount: number;
  pendingPaymentsCount: number;
  pendingTotal: number;
  totalCollectedToday: number;
  todaySessions: Session[];
  pendingPayments: Payment[];
}
