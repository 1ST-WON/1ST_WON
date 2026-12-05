import { z } from "zod";

export const loginSchema = z.object({
  loginId: z
    .string()
    .trim()
    .min(1, "아이디를 입력해 주세요.")
    .max(20, "아이디는 20자 이하여야 합니다."),
  password: z
    .string()
    .min(1, "비밀번호를 입력해 주세요.")
    .max(64, "비밀번호는 64자 이하여야 합니다."),
});

export const registerSchema = z
  .object({
    loginId: z
      .string()
      .trim()
      .regex(
        /^[a-z][a-z0-9]{3,19}$/,
        "영문 소문자로 시작하는 소문자·숫자 4~20자로 입력해 주세요.",
      ),
    password: z
      .string()
      .regex(
        /^(?=.*[A-Za-z])(?=.*[0-9])[!-~]{8,64}$/,
        "영문과 숫자를 포함한 8~64자로 입력해 주세요. 공백과 한글은 쓸 수 없습니다.",
      ),
    passwordConfirm: z.string(),
  })
  .refine((value) => value.password === value.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "비밀번호가 일치하지 않습니다.",
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
