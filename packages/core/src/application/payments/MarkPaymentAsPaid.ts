import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { PaymentMethod } from "../../domain/value-objects/PaymentMethod";

export class MarkPaymentAsPaid {
  constructor(private readonly paymentRepo: PaymentRepository) {}

  async execute(id: string, method?: PaymentMethod): Promise<void> {
    const payment = await this.paymentRepo.findById(id);
    if (!payment) throw new Error("Payment not found");
    payment.status = PaymentStatus.PAID;
    payment.paidAt = new Date();
    if (method) payment.method = method;
    payment.updatedAt = new Date();
    await this.paymentRepo.save(payment);
  }
}
