import Link from "next/link";
import { Header } from "@/components/header";
import { HeroReader } from "@/components/hero-reader";
import { getProfile, homeOf } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { renderMath } from "@/lib/mathtext";

const SAMPLES = [
  { grade: 6, tex: "\\frac{1}{2}+\\frac{1}{3}=\\frac{5}{6}", en: "One half plus one third equals five sixths.", vi: "Một phần hai cộng một phần ba bằng năm phần sáu." },
  { grade: 7, tex: "x^3\\cdot x^4=x^7", en: "x cubed times x to the power of four equals x to the power of seven.", vi: "x mũ ba nhân x mũ bốn bằng x mũ bảy." },
  { grade: 8, tex: "a^2-b^2=(a-b)(a+b)", en: "a squared minus b squared equals a minus b, times a plus b.", vi: "a bình phương trừ b bình phương bằng a trừ b, nhân với a cộng b." },
  { grade: 9, tex: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", en: "x equals negative b, plus or minus the square root of b squared minus four a c, all over two a.", vi: "x bằng trừ b, cộng trừ căn bậc hai của b bình phương trừ bốn a c, tất cả chia cho hai a." },
];

export default async function Home() {
  const { t } = await getT();
  const profile = await getProfile();
  const zones = [
    ["Student Zone", t("Bài học song ngữ, từ vựng có phiên âm và nút nghe, thẻ ghi nhớ, tiến độ của từng em.", "Bilingual lessons, vocabulary with IPA and audio, flashcards and each student's progress.")],
    ["Test Center", t("Bài kiểm tra tính giờ, tự lưu câu trả lời, chấm ngay khi nộp và giải thích từng câu.", "Timed tests that save as you go, mark themselves on submission and explain every question.")],
    ["Mini Projects", t("Dự án toán gắn với đời sống: nộp bài viết, liên kết hoặc tệp, nhận điểm theo tiêu chí.", "Maths projects from real life: hand in text, a link or a file, and get rubric-based marks.")],
    ["Teacher Zone", t("Soạn bài học, ngân hàng câu hỏi, đề kiểm tra và dự án; theo dõi kết quả từng lớp.", "Write lessons, questions, tests and projects, and follow each class's results.")],
  ];
  return (
    <>
      <Header profile={profile} />
      <main className="flex-1">
        <section className="bg-navy text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:py-20">
            <div>
              <h1 className="text-4xl leading-tight font-extrabold sm:text-5xl sm:leading-[1.12]">
                {t("Đọc, hiểu và giải Toán bằng tiếng Anh", "Read, understand and solve maths in English")}
              </h1>
              <p className="mt-5 max-w-prose text-lg text-white/85">
                {t("Nền tảng học Toán song ngữ cho học sinh lớp 6–9 của Tổ Tự nhiên, UK Academy Hạ Long.", "The bilingual maths platform for Grades 6–9, by the Natural Sciences department at UK Academy Hạ Long.")}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                {profile ? (
                  <Link href={homeOf(profile.role)} className="btn btn-gold">{t("Vào khu vực của tôi", "Go to my zone")}</Link>
                ) : (
                  <>
                    <Link href="/register" className="btn btn-gold">{t("Tạo tài khoản học sinh", "Create a student account")}</Link>
                    <Link href="/login" className="btn border border-white/50 hover:border-white">{t("Đăng nhập", "Sign in")}</Link>
                  </>
                )}
              </div>
            </div>
            <HeroReader samples={SAMPLES.map(({ tex, ...s }) => ({ ...s, html: renderMath(tex) }))} />
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {zones.map(([name, text]) => (
              <div key={name} className="border-t-4 border-gold pt-4">
                <dt className="text-xl font-bold">{name}</dt>
                <dd className="mt-2 max-w-prose text-navy-soft">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="border-t border-line bg-white px-4 py-6 text-center text-sm text-navy-soft">
        {t("Tổ Tự nhiên, UK Academy Hạ Long", "Natural Sciences department, UK Academy Hạ Long")}
      </footer>
    </>
  );
}
