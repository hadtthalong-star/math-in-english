import type { T } from "./lang";

const MESSAGES: Record<string, [string, string]> = {
  NOT_ALLOWED: ["Bạn không có quyền thực hiện thao tác này.", "You are not allowed to do this."],
  TEST_CLOSED: ["Bài kiểm tra chưa mở hoặc đã đóng.", "This test is not open yet or has closed."],
  TEST_EMPTY: ["Hãy thêm ít nhất một câu hỏi trước khi công bố.", "Add at least one question before publishing."],
  NO_ATTEMPTS_LEFT: ["Bạn đã dùng hết số lượt làm bài.", "You have no attempts left."],
  TIME_UP: ["Đã hết giờ làm bài.", "Time is up."],
  BAD_CODE: ["Mã lớp không đúng. Hãy hỏi lại giáo viên.", "That class code is not right. Check it with your teacher."],
  EMPTY_SUBMISSION: ["Hãy viết nội dung, dán liên kết hoặc đính kèm tệp.", "Write something, paste a link or attach a file."],
  BAD_SCORE: ["Điểm phải nằm trong khoảng cho phép của từng tiêu chí.", "Each score must be within its criterion's range."],
  BAD_ANSWER: ["Đáp án không hợp lệ với loại câu hỏi này.", "The answer does not fit this question type."],
  TEST_HAS_ATTEMPTS: ["Đã có học sinh làm bài nên không thể đổi danh sách câu hỏi.", "Students have taken this test, so its questions cannot change."],
  RUBRIC_IN_USE: ["Đã có bài được chấm nên không thể đổi tiêu chí.", "Work has been graded, so the rubric cannot change."],
  PRACTICE_IN_TEST: ["Câu hỏi luyện tập không dùng được trong bài kiểm tra của lớp, vì học sinh đã xem được đáp án.", "Practice questions cannot be used in a class test, because students can see their answers."],
  PRACTICE_OPEN: ["Câu tự luận không dùng cho luyện tập tự chấm được.", "Written answers cannot be used for self-marked practice."],
  BAD_SCOPE: ["Hãy chọn đúng lớp, chương và bài: Lesson Test và Exit Ticket cần một bài học, Chapter Test cần một chương, cùng khối với bài kiểm tra.", "Choose the matching grade, chapter and lesson: Lesson Tests and Exit Tickets need a lesson, Chapter Tests need a chapter, in the same grade as the test."],
  GROUP_IN_USE: ["Nhóm đã nộp bài nên không thể xóa nhóm, bớt thành viên hoặc đổi hình thức nộp.", "This group has handed in work, so it cannot be deleted, lose members or change how it hands in."],
  SELF_DEMOTE: ["Bạn không thể tự khóa hoặc tự hạ quyền của mình.", "You cannot lock or demote your own account."],
  BAD_FILE: ["Không đọc được tệp. Hãy kiểm tra tệp có mở được và đúng định dạng không.", "The file could not be read. Check that it opens and has the right format."],
  FILE_CHANGED: ["Tệp trong kho không khớp với tệp đã đăng ký. Hãy tải lại.", "The stored file does not match the one registered. Upload it again."],
  NO_STRUCTURE: ["Không tìm thấy Part, Chapter, Lesson như tài liệu mẫu, nên chưa phân loại được.", "No Part, Chapter and Lesson headings like the sample files were found, so nothing could be sorted."],
  SAVE_FAILED: ["Chưa lưu được nội dung đã trích xuất. Hãy thử lại.", "The extracted content could not be saved. Try again."],
  OCR_OFF: ["Chưa bật đọc bản scan: quản trị hệ thống cần cấu hình ANTHROPIC_API_KEY trên máy chủ.", "Reading scans is off: the site owner needs to set ANTHROPIC_API_KEY on the server."],
  OCR_KEY: ["Khóa API của AI Vision không hợp lệ hoặc hết quyền.", "The AI Vision key is not valid or lacks access."],
  OCR_BUSY: ["AI Vision đang quá tải. Chờ vài phút rồi bấm Tiếp tục; các trang đã đọc được giữ lại.", "AI Vision is busy. Wait a few minutes and press Continue; pages already read are kept."],
  OCR_FAILED: ["Chưa đọc được một nhóm trang. Bấm Tiếp tục để thử lại; các trang đã đọc được giữ lại.", "One group of pages could not be read. Press Continue to try again; pages already read are kept."],
  AI_OFF: ["Chưa bật AI: quản trị hệ thống cần cấu hình ANTHROPIC_API_KEY trên máy chủ.", "AI is off: the site owner needs to set ANTHROPIC_API_KEY on the server."],
  AI_KEY: ["Khóa API của AI không hợp lệ hoặc hết quyền.", "The AI key is not valid or lacks access."],
  AI_BUSY: ["AI đang quá tải. Hãy thử lại sau vài phút.", "The AI service is busy. Try again in a few minutes."],
  AI_FAILED: ["AI chưa trả về kết quả dùng được. Hãy thử lại.", "The AI did not return a usable result. Try again."],
  TRY_FIRST: ["Hãy trả lời trước rồi mới xem đáp án.", "Answer first, then see the solution."],
  EMPTY_ANSWER: ["Hãy viết câu trả lời.", "Write an answer first."],
  NO_QUESTIONS: ["Bài này chưa có câu hỏi kiểm tra.", "This lesson has no test questions yet."],
  MATERIAL_REVIEWED: ["Tài liệu đã có mục được duyệt hoặc sửa nên không thể trích xuất lại.", "Some sections were already reviewed or corrected, so the file cannot be extracted again."],
  MATERIAL_PUBLISHED: ["Mục này đang xuất bản. Hãy gỡ xuống trước khi sửa.", "This section is published. Take it down before changing it."],
  OPEN_ERRORS: ["Còn lỗi chưa xử lý.", "Some errors are still open."],
  NOT_CLASSIFIED: ["Hãy chọn loại mục và chương trước khi duyệt.", "Choose the section type and chapter before approving."],
  NOT_APPROVED: ["Chỉ xuất bản được mục đã duyệt.", "Only approved sections can be published."],
  NO_RIGHTS: ["Quản trị viên chưa xác nhận quyền sử dụng tài liệu này.", "An administrator has not confirmed permission to use this material."],
  NOTE_REQUIRED: ["Hãy ghi rõ lý do hoặc căn cứ.", "State the reason or basis."],
  LESSON_CLOSED: ["Bài học này chưa xuất bản nên học sinh chưa mở được.", "This lesson is not published, so students cannot open it yet."],
  STEP_EMPTY: ["Bài học này không có nội dung cho bước đã chọn.", "This lesson has nothing for the chosen step."],
  SOURCE_CLOSED: ["Nội dung này lấy từ học liệu chưa được duyệt hoặc đã gỡ xuống. Hãy duyệt, xuất bản bản gốc trước khi giao cho học sinh.", "This was taken from material that is not approved and published. Publish the original before setting it for students."],
  NOT_CHECKED: ["Còn câu có nội dung do AI viết chưa được đánh dấu “đã kiểm tra”.", "Some questions written by AI are not ticked as checked yet."],
  NOT_REVIEWED: ["Phiếu chưa được duyệt. Hãy mở phiếu, kiểm tra và bấm “Lưu và duyệt” trước khi giao.", "This worksheet is not approved yet. Open it, check it and choose “Save and approve” first."],
  DOC_CHANGED: ["Phiếu vừa được sửa ở nơi khác. Hãy tải lại trang để xem bản mới nhất.", "This worksheet was changed elsewhere. Reload the page to see the latest version."],
  SHEET_LONG: ["Tệp quá dài: tối đa 10 trang hoặc khoảng 30.000 kí tự. Hãy chia nhỏ rồi chuyển từng phần.", "The file is too long: up to 10 pages or about 30,000 characters. Split it and convert the parts."],
  SHEET_EMPTY: ["Không tìm thấy nội dung nào để chuyển.", "There was nothing to convert."],
  NOT_READY: ["Bài này chưa có học liệu đã duyệt phù hợp.", "This lesson has no suitable approved material yet."],
  BAD_PERIOD: ["Khoảng ngày không hợp lệ.", "Those dates are not a valid period."],
  HAS_CLASSES: ["Hãy chuyển lớp của người này cho giáo viên khác trước.", "Move this person's classes to another teacher first."],
};

type DbError = { message: string; code?: string };

export function errorText(error: DbError, t: T): string {
  const known = MESSAGES[error.message];
  if (known) return t(...known);
  if (error.code === "23503")
    return t("Không thể xóa vì đang có dữ liệu liên quan.", "This cannot be deleted because other records use it.");
  if (error.code === "42501") return t(...MESSAGES.NOT_ALLOWED);
  if (error.code === "23514" || error.code === "23502" || error.code?.startsWith("22"))
    return t("Dữ liệu nhập chưa hợp lệ. Hãy kiểm tra lại.", "Some values are not valid. Check the form.");
  console.error(error);
  return t("Có lỗi khi lưu. Hãy thử lại.", "Saving failed. Try again.");
}
