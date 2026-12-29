import type { Pack } from ".";

const F = String.raw;
export const g6l27: Pack = {
  sha256: "afda25151ee79fbfd9afb71b3a1464b9d80db408960394e2461799070eabc59a",
  lesson: 27,
  title_vi: "Bài 27. Hai bài toán về phân số",
  notes: [
    ["Exercise 1: đề chỉ cho chọn “multiply” hoặc “divide”, nhưng đáp án câu c) là “of”. Thầy cô nên nhắc học sinh hoặc sửa lời dẫn trong Học liệu.", "Exercise 1: the instruction offers only “multiply” or “divide”, but the answer to c) is “of”. Tell students, or correct the instruction in Materials."],
    ["Tài liệu gốc không có phần kí hiệu cho bài này; 4 câu ở bước Kí hiệu Toán học là phần bổ sung.", "The original has no notation part for this lesson; the 4 questions in the Math notation step are additions."],
    ["Tài liệu gốc không có giáo án và kế hoạch phân đoạn cho bài này.", "The original has no lesson plan or segment plan for this lesson."],
  ],
  lines: {
    objective: {
      "1338.r6c2.1": "- Tìm giá trị phân số của một số cho trước.",
      "1338.r6c2.2": "- Tìm một số khi biết giá trị một phân số của số đó.",
      "1338.r6c2.3": "- Giải các bài toán thực tế liên quan đến hai bài toán về phân số.",
    },
    expressions: {
      "1517": "Tìm giá trị phân số của một số cho trước.",
      "1518": "Tìm một số khi biết giá trị một phân số của số đó.",
      "1519": F`$\frac{2}{5}$ của 20 là bao nhiêu?`,
      "1520": F`Nếu $\frac{3}{4}$ của một số là 30 thì số đó là bao nhiêu?`,
      "1521": "Nhân số đã cho với phân số.",
      "1522": "Chia số đã cho cho phân số.",
    },
    worked_examples: {
      "1525": F`Ví dụ 1. Một đoàn tàu chạy với tốc độ tối đa 150 km/h. Tốc độ tối đa của một ô tô bằng $\frac{3}{5}$ tốc độ của đoàn tàu. Tốc độ tối đa của ô tô là bao nhiêu?`,
      "1526": F`Lời giải: Vì tốc độ tối đa của ô tô bằng $\frac{3}{5}$ tốc độ của đoàn tàu nên để tìm tốc độ tối đa của ô tô, ta tính $\frac{3}{5}$ của 150 km/h.`,
      "1527": F`Nhân 150 với $\frac{3}{5}$: $150\times \frac{3}{5}=90$`,
      "1528": "Vậy tốc độ tối đa của ô tô là 90 km/h.",
      "1529": F`Ví dụ 2. Linda đã chi \$40 để mua quà.`,
      "1530": F`Số tiền này bằng $\frac{4}{5}$ tổng số tiền tiết kiệm của Linda.`,
      "1531": "Linda đã tiết kiệm được tất cả bao nhiêu tiền?",
      "1532": F`Lời giải: Vì $\frac{4}{5}$ số tiền tiết kiệm của Linda là \$40 nên để tìm tổng số tiền tiết kiệm, ta chia 40 cho $\frac{4}{5}$.`,
      "1533": F`$40\div \frac{4}{5}=40\times \frac{5}{4}=50$.`,
      "1534": F`Vậy Linda đã tiết kiệm được tất cả \$50.`,
    },
    worksheet: {
      "1536": "Bài tập 1. Điền từ đúng vào chỗ trống: “multiply” (nhân) hoặc “divide” (chia).",
      "1537": "a) Để tìm giá trị phân số của một số cho trước, ta __________ số đó với phân số.",
      "1538": "b) Để tìm một số khi biết giá trị một phân số của số đó, ta __________ giá trị đã biết cho phân số.",
      "1539": F`c) Để tìm $\frac{3}{4}$ __________ 40, ta nhân 40 với $\frac{3}{4}$.`,
      "1540": "Bài tập 2. Tính.",
      "1541": F`a) $\frac{4}{15}$ của 210 dặm.`,
      "1542": F`b) $\frac{14}{3}$ của \$15.`,
      "1543": F`c) $\frac{1}{3}$ của một sợi dây cáp dài 6 m. Sợi dây cáp dài bao nhiêu?`,
      "1544": F`d) $\frac{2}{7}$ số tiền tiết kiệm của Rey là \$18. Tổng số tiền tiết kiệm của Rey là bao nhiêu?`,
      "1545": F`Bài tập 3. Mark đang lái xe về quê. Mark đã đi được 60 km. Quãng đường này bằng $\frac{2}{3}$ tổng quãng đường.`,
      "1546": "Tổng quãng đường của chuyến đi là bao nhiêu?",
      "1547": "Bài tập 4. Trong một trận bóng đá ở Sân vận động Quốc gia Mỹ Đình, Hà Nội, có khoảng 40 000 cổ động viên.",
      "1548": F`$\frac{5}{8}$ số cổ động viên cổ vũ cho Việt Nam. Số còn lại cổ vũ cho Thái Lan.`,
      "1549": "Có bao nhiêu cổ động viên cổ vũ cho Thái Lan?",
      "1550": F`Bài tập 5. Alex mua 20 quả táo hết \$15. $\frac{1}{5}$ số táo bị hỏng nên phải bỏ đi. Sau đó Alex bán mỗi quả táo còn lại với giá \$1.50.`,
      "1551": "Alex lãi bao nhiêu tiền?",
    },
  },
  fill: {
    ex1a: {
      prompt_vi: "Để tìm giá trị phân số của một số cho trước, ta __________ số đó với phân số.",
      hint_en: "Look at Example 1. What did we do with 150 and the fraction?", hint_vi: "Xem Ví dụ 1. Ta đã làm gì với 150 và phân số?",
      explanation_en: F`To find $\frac{3}{5}$ of 150, we multiply: $150\times\frac{3}{5}$. So the word is **multiply**.`, explanation_vi: F`Để tìm $\frac{3}{5}$ của 150, ta nhân: $150\times\frac{3}{5}$. Từ cần điền là **multiply**.`,
    },
    ex1b: {
      prompt_vi: "Để tìm một số khi biết giá trị một phân số của số đó, ta __________ giá trị đã biết cho phân số.",
      hint_en: "Look at Example 2. We know the part and want the whole.", hint_vi: "Xem Ví dụ 2. Ta biết một phần và cần tìm toàn bộ.",
      explanation_en: F`We know that $\frac{4}{5}$ of the savings is 40, so we divide: $40\div\frac{4}{5}$. So the word is **divide**.`, explanation_vi: F`Biết $\frac{4}{5}$ số tiền tiết kiệm là 40, ta chia: $40\div\frac{4}{5}$. Từ cần điền là **divide**.`,
    },
    ex1c: {
      prompt_vi: F`Để tìm $\frac{3}{4}$ __________ 40, ta nhân 40 với $\frac{3}{4}$.`,
      hint_en: "The missing word is a short word that joins the fraction and the amount. It is not “multiply” or “divide”.", hint_vi: "Từ còn thiếu là một từ ngắn nối phân số với số đã cho, không phải “multiply” hay “divide”.",
      explanation_en: F`We say “three quarters **of** 40”. In maths, “of” after a fraction tells us to multiply.`, explanation_vi: F`Ta nói “three quarters **of** 40” ($\frac{3}{4}$ của 40). Trong Toán, “of” đứng sau phân số cho biết cần nhân.`,
    },
    ex2a: {
      prompt_vi: F`Tính $\frac{4}{15}$ của 210 dặm.`,
      hint_en: "You know the whole amount. Multiply it by the fraction.", hint_vi: "Em đã biết toàn bộ. Hãy nhân số đó với phân số.",
      explanation_en: F`$210\times\frac{4}{15}=\frac{210\times 4}{15}=14\times 4=56$. The answer is 56 miles.`, explanation_vi: F`$210\times\frac{4}{15}=\frac{210\times 4}{15}=14\times 4=56$. Đáp số: 56 dặm.`,
    },
    ex2b: {
      prompt_vi: F`Tính $\frac{14}{3}$ của \$15.`,
      hint_en: F`Multiply 15 by the fraction. The fraction is greater than 1, so expect an answer greater than \$15.`, hint_vi: F`Nhân 15 với phân số. Phân số lớn hơn 1 nên kết quả phải lớn hơn \$15.`,
      explanation_en: F`$15\times\frac{14}{3}=5\times 14=70$. The answer is \$70.`, explanation_vi: F`$15\times\frac{14}{3}=5\times 14=70$. Đáp số: \$70.`,
    },
    ex2c: {
      prompt_vi: F`$\frac{1}{3}$ của một sợi dây cáp dài 6 m. Sợi dây cáp dài bao nhiêu mét?`,
      hint_en: "6 m is only a part. Divide it by the fraction to find the whole length.", hint_vi: "6 m chỉ là một phần. Chia 6 cho phân số để tìm cả chiều dài.",
      explanation_en: F`$6\div\frac{1}{3}=6\times 3=18$. The cable is 18 m long.`, explanation_vi: F`$6\div\frac{1}{3}=6\times 3=18$. Sợi dây cáp dài 18 m.`,
    },
    ex2d: {
      prompt_vi: F`$\frac{2}{7}$ số tiền tiết kiệm của Rey là \$18. Tổng số tiền tiết kiệm của Rey là bao nhiêu?`,
      hint_en: F`\$18 is a part of the savings. Which operation gives the whole?`, hint_vi: F`\$18 là một phần của số tiền tiết kiệm. Phép tính nào cho ta toàn bộ?`,
      explanation_en: F`$18\div\frac{2}{7}=18\times\frac{7}{2}=9\times 7=63$. Rey's total savings are \$63.`, explanation_vi: F`$18\div\frac{2}{7}=18\times\frac{7}{2}=9\times 7=63$. Rey tiết kiệm được tất cả \$63.`,
    },
    ex3: {
      prompt_vi: F`Mark đã đi được 60 km, bằng $\frac{2}{3}$ tổng quãng đường. Tổng quãng đường của chuyến đi là bao nhiêu ki-lô-mét?`,
      hint_en: "60 km is a part of the trip, so the total distance must be more than 60 km.", hint_vi: "60 km là một phần của chuyến đi nên tổng quãng đường phải lớn hơn 60 km.",
      explanation_en: F`$60\div\frac{2}{3}=60\times\frac{3}{2}=90$. The total distance is 90 km.`, explanation_vi: F`$60\div\frac{2}{3}=60\times\frac{3}{2}=90$. Tổng quãng đường là 90 km.`,
    },
    ex4: {
      prompt_vi: F`Có khoảng 40 000 cổ động viên, $\frac{5}{8}$ cổ vũ cho Việt Nam, số còn lại cổ vũ cho Thái Lan. Có bao nhiêu người cổ vũ cho Thái Lan?`,
      hint_en: "First find how many fans supported Vietnam, or find the fraction for Thailand.", hint_vi: "Trước hết tìm số người cổ vũ cho Việt Nam, hoặc tìm phân số chỉ số người cổ vũ cho Thái Lan.",
      explanation_en: F`Fans for Vietnam: $40\,000\times\frac{5}{8}=25\,000$. Fans for Thailand: $40\,000-25\,000=15\,000$.`, explanation_vi: F`Số người cổ vũ cho Việt Nam: $40\,000\times\frac{5}{8}=25\,000$. Số người cổ vũ cho Thái Lan: $40\,000-25\,000=15\,000$.`,
    },
    ex5: {
      prompt_vi: F`Alex mua 20 quả táo hết \$15, bỏ đi $\frac{1}{5}$ số táo bị hỏng rồi bán mỗi quả còn lại với giá \$1.50. Alex lãi bao nhiêu?`,
      hint_en: "Work in three steps: the good apples, the money from selling them, then the profit.", hint_vi: "Làm ba bước: số táo còn tốt, số tiền bán được, rồi tiền lãi.",
      explanation_en: F`Bad apples: $20\times\frac{1}{5}=4$, so 16 are left. Money from selling: $16\times 1.5=24$. Profit: $24-15=9$. Alex's profit is \$9.`, explanation_vi: F`Số táo hỏng: $20\times\frac{1}{5}=4$, còn 16 quả. Tiền bán được: $16\times 1.5=24$. Tiền lãi: $24-15=9$. Alex lãi \$9.`,
    },
  },
  items: [
    {
      key: "x-n1", step: "notation", type: "mcq", prompt_en: F`How do you read $\frac{3}{5}$?`, prompt_vi: F`Đọc $\frac{3}{5}$ như thế nào?`,
      options: ["three fifths", "five thirds", "three fives", "third fives"], notes: ["", F`five thirds is $\frac{5}{3}$`, "The denominator needs an ordinal word: fifths", "The numerator is a counting number: three"], answer: "0",
      explanation_en: F`Read the numerator as a number and the denominator as an ordinal: $\frac{3}{5}$ is “three fifths”. You can also say “three over five”.`, explanation_vi: F`Đọc tử số bằng số đếm, mẫu số bằng số thứ tự: $\frac{3}{5}$ là “three fifths”. Cũng có thể đọc “three over five”.`,
    },
    {
      key: "x-n2", step: "notation", type: "mcq", prompt_en: F`How do you read $150\times\frac{3}{5}=90$?`, prompt_vi: F`Đọc $150\times\frac{3}{5}=90$ như thế nào?`,
      options: ["One hundred and fifty divided by three fifths equals ninety", "One hundred and fifty times three fifths equals ninety", "One hundred and fifty plus three fifths equals ninety", "One hundred and fifteen times three fifths equals ninety"],
      notes: [F`“divided by” is $\div$`, "", F`“plus” is $+$`, "one hundred and fifteen is 115"], answer: "1",
      explanation_en: F`$\times$ is read “times” or “multiplied by”; $=$ is read “equals”.`, explanation_vi: F`$\times$ đọc là “times” hoặc “multiplied by”; $=$ đọc là “equals”.`,
    },
    {
      key: "x-n3", step: "notation", type: "mcq", prompt_en: F`Which expression means “forty divided by four fifths”?`, prompt_vi: "Biểu thức nào có nghĩa là “forty divided by four fifths”?",
      options: [F`$40\times\frac{4}{5}$`, F`$\frac{4}{5}\div 40$`, F`$40\div\frac{4}{5}$`, F`$40\div\frac{5}{4}$`], notes: ["This says forty times four fifths", "This says four fifths divided by forty", "", "This says forty divided by five quarters"], answer: "2",
      explanation_en: F`The number before “divided by” comes first: $40\div\frac{4}{5}$.`, explanation_vi: F`Số đứng trước “divided by” viết trước: $40\div\frac{4}{5}$.`,
    },
    {
      key: "x-n4", step: "notation", type: "mcq", prompt_en: "How do you read “150 km/h”?", prompt_vi: "Đọc “150 km/h” như thế nào?",
      options: ["one hundred and fifty kilometres and hours", "one hundred and fifty kilometres", "one hundred and fifty hours per kilometre", "one hundred and fifty kilometres per hour"], notes: ["The sign / is read “per”", "The hour is missing", "The order is reversed", ""], answer: "3",
      explanation_en: "km/h is read “kilometres per hour”. The sign / means “per”, for each hour.", explanation_vi: "km/h đọc là “kilometres per hour”. Dấu / đọc là “per”, nghĩa là trong mỗi giờ.",
    },
    {
      key: "x-s1", step: "sentences", type: "mcq", prompt_en: F`“$\frac{3}{4}$ of a number is 30. What is the number?” What should you do?`, prompt_vi: F`“$\frac{3}{4}$ của một số là 30. Số đó là bao nhiêu?” Em cần làm gì?`,
      options: [F`Multiply 30 by $\frac{3}{4}$.`, F`Divide 30 by $\frac{3}{4}$.`, F`Subtract $\frac{3}{4}$ from 30.`, F`Divide $\frac{3}{4}$ by 30.`], notes: [F`That finds $\frac{3}{4}$ of 30, but 30 is already the part`, "", "“of” does not mean subtract", "The order is reversed"], answer: "1",
      explanation_en: F`30 is the part and we want the whole, so divide: $30\div\frac{3}{4}=40$.`, explanation_vi: F`30 là một phần, cần tìm toàn bộ nên ta chia: $30\div\frac{3}{4}=40$.`,
    },
    {
      key: "x-s2", step: "sentences", type: "text", prompt_en: F`Complete the sentence: What is $\frac{2}{5}$ ______ 20?`, prompt_vi: F`Hoàn thành câu hỏi: $\frac{2}{5}$ của 20 là bao nhiêu?`, answer: "of",
      explanation_en: F`We say “two fifths **of** twenty”.`, explanation_vi: F`Ta nói “two fifths **of** twenty”.`,
    },
    {
      key: "x-r1", step: "paragraph", type: "mcq", prompt_en: "Example 1: Why do we multiply 150 by the fraction?", prompt_vi: "Ví dụ 1: Vì sao ta nhân 150 với phân số?",
      options: ["Because we know the train's speed and need a fraction of it", "Because we know the car's speed and need the train's speed", "Because the car is faster than the train", "Because 150 is greater than the fraction"],
      notes: ["", "The car's speed is what we are looking for", "The car is slower: 90 km/h", "The size of the numbers does not decide the operation"], answer: "0",
      explanation_en: F`The train's speed is the given amount. The car's speed is $\frac{3}{5}$ **of** it, so we multiply.`, explanation_vi: F`Tốc độ của tàu là số đã cho. Tốc độ của ô tô bằng $\frac{3}{5}$ **của** số đó nên ta nhân.`,
    },
    {
      key: "x-r2", step: "paragraph", type: "mcq", prompt_en: F`Example 2: What does \$40 stand for?`, prompt_vi: F`Ví dụ 2: \$40 là số tiền nào?`,
      options: ["Linda's total savings", F`The money Linda has left`, F`$\frac{4}{5}$ of Linda's savings`, F`$\frac{1}{5}$ of Linda's savings`], notes: [F`Her total savings are \$50`, F`She has \$10 left`, "", F`That is \$10, the money she has left`], answer: "2",
      explanation_en: F`The text says that the \$40 spent on gifts is $\frac{4}{5}$ of her total savings.`, explanation_vi: F`Đề bài cho biết \$40 mua quà bằng $\frac{4}{5}$ tổng số tiền tiết kiệm.`,
    },
    {
      key: "x-r3", step: "paragraph", type: "mcq", prompt_en: F`Example 2: Which step comes after $40\div\frac{4}{5}$?`, prompt_vi: F`Ví dụ 2: Bước nào đứng sau $40\div\frac{4}{5}$?`,
      options: [F`$40\times\frac{4}{5}$`, F`$40\div\frac{5}{4}$`, F`$\frac{4}{5}\times\frac{1}{40}$`, F`$40\times\frac{5}{4}$`], notes: ["The fraction must be turned upside down", "The division must become a multiplication", "Only the divisor is turned upside down, not 40", ""], answer: "3",
      explanation_en: F`Dividing by a fraction is the same as multiplying by its reciprocal, so $40\div\frac{4}{5}=40\times\frac{5}{4}$.`, explanation_vi: F`Chia cho một phân số bằng nhân với phân số nghịch đảo của nó: $40\div\frac{4}{5}=40\times\frac{5}{4}$.`,
    },
    {
      key: "x-r4", step: "paragraph", type: "truefalse", prompt_en: "True or false: when we know a part and its fraction (less than 1), the whole is greater than the part.", prompt_vi: "Đúng hay sai: khi biết một phần và phân số tương ứng (nhỏ hơn 1), toàn bộ lớn hơn phần đó.", answer: "true",
      explanation_en: F`In Example 2 the part is \$40 and the whole is \$50. Use this to check your answer.`, explanation_vi: F`Trong Ví dụ 2, một phần là \$40, toàn bộ là \$50. Dùng nhận xét này để kiểm tra kết quả.`,
    },
  ],
};
