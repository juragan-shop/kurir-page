
type ClerkError = {
  code?: string;
  message?: string;
  longMessage?: string;
};

const CLERK_ERROR_MESSAGES: Record<string, string> = {
  form_identifier_exists: "Email ini sudah terdaftar.",
  form_password_incorrect: "Password yang kamu masukkan salah.",
  form_password_pwned: "Password ini pernah ditemukan dalam kebocoran data. Gunakan password lain.",
  form_password_length_too_short: "Password terlalu pendek.",
  form_password_not_strong_enough: "Password kurang kuat. Gunakan kombinasi huruf, angka, dan simbol.",
  form_password_validation_failed: "Password tidak memenuhi persyaratan keamanan.",
  form_param_format_invalid: "Format data yang dimasukkan tidak valid.",
  form_param_missing: "Ada kolom yang wajib diisi.",
  form_identifier_not_found: "Email belum terdaftar.",
  form_identifier_not_allowed: "Email ini tidak diizinkan.",
  form_code_incorrect: "Kode verifikasi yang kamu masukkan salah.",
  form_code_expired: "Kode verifikasi sudah kedaluwarsa.",
  form_code_invalid: "Kode verifikasi tidak valid.",
  session_exists: "Kamu sudah login.",
  session_not_found: "Sesi login tidak ditemukan. Silakan login kembali.",
  not_allowed_access: "Kamu tidak memiliki izin untuk melakukan tindakan ini.",
  too_many_requests: "Terlalu banyak percobaan. Silakan coba lagi nanti.",
};

export function getClerkError(error: unknown): string {
  if (!error) return "Terjadi kesalahan. Silakan coba lagi.";

  // Clerk biasanya mengembalikan error dalam bentuk errors[]
  const clerkError = error as {
    errors?: ClerkError[];
    message?: string;
  };

  const firstError = clerkError.errors?.[0];

  if (firstError?.code) {
    const translated = CLERK_ERROR_MESSAGES[firstError.code];

    if (translated) return translated;
  }

  const message = firstError?.longMessage || firstError?.message || clerkError.message;

  if (!message) {
    return "Terjadi kesalahan. Silakan coba lagi.";
  }

  // Fallback berdasarkan pesan error
  const normalizedMessage = message.toLowerCase();

  if (normalizedMessage.includes("already exists")) {
    return "Email ini sudah terdaftar.";
  }

  if (normalizedMessage.includes("password")) {
    return "Password tidak valid atau tidak memenuhi persyaratan.";
  }

  if (normalizedMessage.includes("network")) {
    return "Koneksi internet bermasalah. Periksa koneksi kamu.";
  }

  return "Terjadi kesalahan. Silakan coba lagi.";
}
