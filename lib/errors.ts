export class AppError extends Error {
  status: number;
  code: string;

  constructor(
    message: string,
    options: { status?: number; code?: string } = {},
  ) {
    super(message);
    this.name = "AppError";
    this.status = options.status ?? 400;
    this.code = options.code ?? "bad_request";
  }
}

export function toApiError(error: unknown): {
  message: string;
  status: number;
  code: string;
} {
  if (error instanceof AppError) {
    return { message: error.message, status: error.status, code: error.code };
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes("user rejected") || message.includes("rejected the request")) {
      return {
        message: "You cancelled in your wallet. Nothing was sent.",
        status: 400,
        code: "user_rejected",
      };
    }
    if (message.includes("insufficient funds") || message.includes("insufficient lamports")) {
      return {
        message: "Not enough SOL for the network fee. Add a little SOL and try again.",
        status: 400,
        code: "insufficient_fee",
      };
    }
    if (message.includes("blockhash not found") || message.includes("block height exceeded")) {
      return {
        message: "The quote expired before it was signed. Try again.",
        status: 400,
        code: "expired",
      };
    }
  }

  return {
    message: "Something went wrong. Nothing was sent. Try again.",
    status: 500,
    code: "internal",
  };
}
