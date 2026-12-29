-- Starter curriculum, no user accounts. Safe to run more than once.

begin;

insert into public.topics (id, grade, title_en, title_vi, position) values
('de4da6e6-1cf5-54d2-977d-454f30eee868', 6, 'Integers', 'Số nguyên', 0),
('d520d959-d5f5-545c-9885-5bf4951bb185', 6, 'Fractions', 'Phân số', 1),
('e9204816-1c39-55f9-8f58-eb23b625bbb1', 7, 'Rational numbers and powers', 'Số hữu tỉ và lũy thừa', 2),
('a798021e-1686-54e3-b6a2-9de63e08027d', 7, 'Triangles', 'Tam giác', 3),
('063ea5e1-ee28-50fe-b2f1-b4e913f4642c', 8, 'Algebraic identities', 'Hằng đẳng thức đáng nhớ', 4),
('3a522fba-9561-58e6-be03-07b010dd880c', 8, 'Pythagoras'' theorem', 'Định lí Pythagore', 5),
('3dcc35b0-9323-5d4c-98be-e1e54abf3c56', 9, 'Quadratic equations', 'Phương trình bậc hai', 6),
('1d439345-121e-5a1e-834e-013e6b2dd0e1', 9, 'Trigonometric ratios', 'Tỉ số lượng giác của góc nhọn', 7)
on conflict do nothing;

insert into public.lessons (id, topic_id, title_en, title_vi, content_en, content_vi, position, published, created_by) values
('75124067-acd6-5cb3-9eed-fdcdb55e2a48', 'de4da6e6-1cf5-54d2-977d-454f30eee868', 'Adding and subtracting integers', 'Cộng và trừ số nguyên', '## Key idea
**Integers** are the numbers $\ldots,-3,-2,-1,0,1,2,3,\ldots$ On a number line, adding a positive number moves you right; adding a negative number moves you left.

- Same signs: add the absolute values and keep the sign.
- Different signs: subtract the absolute values and keep the sign of the number with the larger absolute value.

To **subtract** an integer, add its opposite:

$$a-b=a+(-b)$$

## Worked example
Calculate $-7-(-4)$.

$$-7-(-4)=-7+4=-3$$

We read this as: "Negative seven minus negative four equals negative three."', '## Ý chính
**Số nguyên** gồm $\ldots,-3,-2,-1,0,1,2,3,\ldots$ Trên trục số, cộng một số dương là đi sang phải; cộng một số âm là đi sang trái.

- Cùng dấu: cộng hai giá trị tuyệt đối và giữ nguyên dấu.
- Khác dấu: lấy giá trị tuyệt đối lớn trừ giá trị tuyệt đối nhỏ và lấy dấu của số có giá trị tuyệt đối lớn hơn.

Muốn **trừ** một số nguyên, ta cộng với số đối của nó:

$$a-b=a+(-b)$$

## Ví dụ
Tính $-7-(-4)$.

$$-7-(-4)=-7+4=-3$$', 1, true, null),
('9b262b8d-905c-5a1a-a554-27d7d9632e75', 'd520d959-d5f5-545c-9885-5bf4951bb185', 'Adding fractions', 'Cộng phân số', '## Key idea
To add fractions with the **same denominator**, add the numerators and keep the denominator. With **different denominators**, first rewrite them with a common denominator.

$$\frac{a}{m}+\frac{b}{m}=\frac{a+b}{m}$$

## Worked example
Calculate $\frac{1}{2}+\frac{1}{3}$. The least common denominator of 2 and 3 is 6.

$$\frac{1}{2}+\frac{1}{3}=\frac{3}{6}+\frac{2}{6}=\frac{5}{6}$$

We read this as: "One half plus one third equals five sixths."', '## Ý chính
Muốn cộng hai phân số **cùng mẫu**, ta cộng các tử và giữ nguyên mẫu. Nếu **khác mẫu**, ta quy đồng mẫu trước.

$$\frac{a}{m}+\frac{b}{m}=\frac{a+b}{m}$$

## Ví dụ
Tính $\frac{1}{2}+\frac{1}{3}$. Mẫu chung nhỏ nhất của 2 và 3 là 6.

$$\frac{1}{2}+\frac{1}{3}=\frac{3}{6}+\frac{2}{6}=\frac{5}{6}$$', 1, true, null),
('06edcebb-36e9-51af-83f9-dfdae09ab039', 'e9204816-1c39-55f9-8f58-eb23b625bbb1', 'Powers of rational numbers', 'Lũy thừa của số hữu tỉ', '## Key idea
A **rational number** can be written as $\frac{a}{b}$ with integers $a,b$ and $b\ne 0$. In the power $x^n$, $x$ is the **base** and $n$ is the **exponent**.

$$x^m\cdot x^n=x^{m+n}\qquad x^m:x^n=x^{m-n}\ (x\ne 0,\ m\ge n)\qquad (x^m)^n=x^{mn}$$

## Worked example
Simplify $\left(\frac{1}{2}\right)^3\cdot\left(\frac{1}{2}\right)^2$.

$$\left(\frac{1}{2}\right)^3\cdot\left(\frac{1}{2}\right)^2=\left(\frac{1}{2}\right)^5=\frac{1}{32}$$

We read $x^2$ as "x squared", $x^3$ as "x cubed" and $x^5$ as "x to the power of five".', '## Ý chính
**Số hữu tỉ** là số viết được dưới dạng $\frac{a}{b}$ với $a,b$ là số nguyên và $b\ne 0$. Trong lũy thừa $x^n$, $x$ là **cơ số** và $n$ là **số mũ**.

$$x^m\cdot x^n=x^{m+n}\qquad x^m:x^n=x^{m-n}\ (x\ne 0,\ m\ge n)\qquad (x^m)^n=x^{mn}$$

## Ví dụ
Rút gọn $\left(\frac{1}{2}\right)^3\cdot\left(\frac{1}{2}\right)^2$.

$$\left(\frac{1}{2}\right)^3\cdot\left(\frac{1}{2}\right)^2=\left(\frac{1}{2}\right)^5=\frac{1}{32}$$', 1, true, null),
('8e94ce62-5264-5477-ab1b-0d28f008019f', 'a798021e-1686-54e3-b6a2-9de63e08027d', 'Angles in a triangle', 'Tổng các góc của tam giác', '## Key idea
The angles of a triangle add up to $180^\circ$:

$$\widehat{A}+\widehat{B}+\widehat{C}=180^\circ$$

An **exterior angle** of a triangle equals the sum of the two interior angles that are not adjacent to it.

## Worked example
In triangle $ABC$, $\widehat{A}=50^\circ$ and $\widehat{B}=60^\circ$. Find $\widehat{C}$.

$$\widehat{C}=180^\circ-50^\circ-60^\circ=70^\circ$$

All three angles are less than $90^\circ$, so $ABC$ is an **acute triangle**.', '## Ý chính
Tổng ba góc của một tam giác bằng $180^\circ$:

$$\widehat{A}+\widehat{B}+\widehat{C}=180^\circ$$

Mỗi **góc ngoài** của tam giác bằng tổng hai góc trong không kề với nó.

## Ví dụ
Cho tam giác $ABC$ có $\widehat{A}=50^\circ$ và $\widehat{B}=60^\circ$. Tính $\widehat{C}$.

$$\widehat{C}=180^\circ-50^\circ-60^\circ=70^\circ$$

Cả ba góc đều nhỏ hơn $90^\circ$ nên $ABC$ là **tam giác nhọn**.', 1, true, null),
('d59188db-5308-5a88-b2ad-dfc4f2a817b0', '063ea5e1-ee28-50fe-b2f1-b4e913f4642c', 'Square of a sum and difference of squares', 'Bình phương của một tổng và hiệu hai bình phương', '## Key idea
These **identities** are true for all values of $a$ and $b$:

$$(a+b)^2=a^2+2ab+b^2$$

$$(a-b)^2=a^2-2ab+b^2$$

$$a^2-b^2=(a-b)(a+b)$$

## Worked example
**Expand** $(x+3)^2$ and **factorise** $x^2-25$.

$$(x+3)^2=x^2+6x+9$$

$$x^2-25=(x-5)(x+5)$$

We read $(x+3)^2$ as "x plus three, all squared".', '## Ý chính
Các **hằng đẳng thức** sau đúng với mọi giá trị của $a$ và $b$:

$$(a+b)^2=a^2+2ab+b^2$$

$$(a-b)^2=a^2-2ab+b^2$$

$$a^2-b^2=(a-b)(a+b)$$

## Ví dụ
**Khai triển** $(x+3)^2$ và **phân tích thành nhân tử** $x^2-25$.

$$(x+3)^2=x^2+6x+9$$

$$x^2-25=(x-5)(x+5)$$', 1, true, null),
('7574a538-94b1-5d29-9eb6-0f25926539f6', '3a522fba-9561-58e6-be03-07b010dd880c', 'Using Pythagoras'' theorem', 'Vận dụng định lí Pythagore', '## Key idea
In a **right-angled triangle**, the square of the **hypotenuse** equals the sum of the squares of the other two sides:

$$c^2=a^2+b^2$$

The **converse** is also true: if $c^2=a^2+b^2$, the triangle is right-angled.

## Worked example
A right-angled triangle has legs of 6 cm and 8 cm. Find the hypotenuse $c$.

$$c^2=6^2+8^2=100\Rightarrow c=10\text{ cm}$$

Check a triangle with sides 5, 12 and 13: $5^2+12^2=169=13^2$, so it is right-angled.', '## Ý chính
Trong một **tam giác vuông**, bình phương của **cạnh huyền** bằng tổng các bình phương của hai cạnh góc vuông:

$$c^2=a^2+b^2$$

**Định lí đảo** cũng đúng: nếu $c^2=a^2+b^2$ thì tam giác đó vuông.

## Ví dụ
Một tam giác vuông có hai cạnh góc vuông dài 6 cm và 8 cm. Tính cạnh huyền $c$.

$$c^2=6^2+8^2=100\Rightarrow c=10\text{ cm}$$

Xét tam giác có ba cạnh 5, 12, 13: $5^2+12^2=169=13^2$ nên tam giác đó vuông.', 1, true, null),
('f44a3e90-609a-5222-a501-f671f636f93c', '3dcc35b0-9323-5d4c-98be-e1e54abf3c56', 'The quadratic formula', 'Công thức nghiệm của phương trình bậc hai', '## Key idea
A **quadratic equation** has the form $ax^2+bx+c=0$ with $a\ne 0$. Its **discriminant** is

$$\Delta=b^2-4ac$$

- If $\Delta>0$, there are two distinct **roots**.
- If $\Delta=0$, there is a repeated root $x=-\frac{b}{2a}$.
- If $\Delta<0$, there are no real roots.

$$x=\frac{-b\pm\sqrt{\Delta}}{2a}$$

## Worked example
Solve $x^2-5x+6=0$.

$$\Delta=(-5)^2-4\cdot1\cdot6=1\Rightarrow x_1=\frac{5+1}{2}=3,\quad x_2=\frac{5-1}{2}=2$$', '## Ý chính
**Phương trình bậc hai** có dạng $ax^2+bx+c=0$ với $a\ne 0$. **Biệt thức** của phương trình là

$$\Delta=b^2-4ac$$

- Nếu $\Delta>0$, phương trình có hai **nghiệm** phân biệt.
- Nếu $\Delta=0$, phương trình có nghiệm kép $x=-\frac{b}{2a}$.
- Nếu $\Delta<0$, phương trình vô nghiệm.

$$x=\frac{-b\pm\sqrt{\Delta}}{2a}$$

## Ví dụ
Giải phương trình $x^2-5x+6=0$.

$$\Delta=(-5)^2-4\cdot1\cdot6=1\Rightarrow x_1=\frac{5+1}{2}=3,\quad x_2=\frac{5-1}{2}=2$$', 1, true, null),
('9deddb85-ac11-59fd-abd0-054c98b059ad', '1d439345-121e-5a1e-834e-013e6b2dd0e1', 'Sine, cosine and tangent', 'Sin, côsin và tang', '## Key idea
For an **acute angle** $\alpha$ in a right-angled triangle:

$$\sin\alpha=\frac{\text{opposite}}{\text{hypotenuse}}\qquad\cos\alpha=\frac{\text{adjacent}}{\text{hypotenuse}}\qquad\tan\alpha=\frac{\text{opposite}}{\text{adjacent}}$$

## Worked example
A right-angled triangle has sides 3, 4 and 5. Let $\alpha$ be the angle opposite the side of length 3.

$$\sin\alpha=\frac{3}{5}\qquad\cos\alpha=\frac{4}{5}\qquad\tan\alpha=\frac{3}{4}$$

We read $\sin 30^\circ$ as "sine of thirty degrees".', '## Ý chính
Với **góc nhọn** $\alpha$ trong tam giác vuông:

$$\sin\alpha=\frac{\text{cạnh đối}}{\text{cạnh huyền}}\qquad\cos\alpha=\frac{\text{cạnh kề}}{\text{cạnh huyền}}\qquad\tan\alpha=\frac{\text{cạnh đối}}{\text{cạnh kề}}$$

## Ví dụ
Một tam giác vuông có ba cạnh 3, 4, 5. Gọi $\alpha$ là góc đối diện với cạnh có độ dài 3.

$$\sin\alpha=\frac{3}{5}\qquad\cos\alpha=\frac{4}{5}\qquad\tan\alpha=\frac{3}{4}$$', 1, true, null)
on conflict do nothing;

insert into public.vocabulary (id, lesson_id, term_en, ipa, meaning_vi, example_en, position) values
('96115586-a51d-5c31-8f88-d4f8d731497e', '75124067-acd6-5cb3-9eed-fdcdb55e2a48', 'integer', '/ˈɪntɪdʒə(r)/', 'số nguyên', 'Negative five is an integer.', 0),
('5dd9bc87-69ab-57ab-9328-31db63b8b395', '75124067-acd6-5cb3-9eed-fdcdb55e2a48', 'number line', '/ˈnʌmbə laɪn/', 'trục số', 'Mark −2 on the number line.', 1),
('bd08b225-2ac9-5cb5-9b22-0df1a9b1f133', '75124067-acd6-5cb3-9eed-fdcdb55e2a48', 'absolute value', '/ˌæbsəluːt ˈvæljuː/', 'giá trị tuyệt đối', 'The absolute value of −8 is 8.', 2),
('04d54000-54f6-5a61-aea8-cff2ce9d2201', '75124067-acd6-5cb3-9eed-fdcdb55e2a48', 'opposite', '/ˈɒpəzɪt/', 'số đối', 'The opposite of 6 is −6.', 3),
('59915689-668c-5804-8ad7-a1deaf98507a', '9b262b8d-905c-5a1a-a554-27d7d9632e75', 'fraction', '/ˈfrækʃn/', 'phân số', 'Three quarters is a fraction.', 0),
('a7923c2a-a92e-5196-b3cb-9b3d0d8275e4', '9b262b8d-905c-5a1a-a554-27d7d9632e75', 'numerator', '/ˈnjuːməreɪtə(r)/', 'tử số', 'The numerator of 2/5 is 2.', 1),
('92951b81-d173-5ba2-91d6-8041e676fb8c', '9b262b8d-905c-5a1a-a554-27d7d9632e75', 'denominator', '/dɪˈnɒmɪneɪtə(r)/', 'mẫu số', 'The denominator of 2/5 is 5.', 2),
('b341986a-95ba-5168-a39e-038a5ab3371b', '9b262b8d-905c-5a1a-a554-27d7d9632e75', 'common denominator', '/ˌkɒmən dɪˈnɒmɪneɪtə(r)/', 'mẫu số chung', 'Use 12 as a common denominator.', 3),
('88ab6826-51c0-5a22-b685-1ab3a639d503', '06edcebb-36e9-51af-83f9-dfdae09ab039', 'rational number', '/ˌræʃnəl ˈnʌmbə(r)/', 'số hữu tỉ', '0.75 is a rational number.', 0),
('a9ed6d38-bd05-5f9e-840e-2f995a762eec', '06edcebb-36e9-51af-83f9-dfdae09ab039', 'power', '/ˈpaʊə(r)/', 'lũy thừa', 'Eight is a power of two.', 1),
('626bf053-78be-5d18-ae7a-30f43e44ae2b', '06edcebb-36e9-51af-83f9-dfdae09ab039', 'base', '/beɪs/', 'cơ số', 'The base of 5³ is 5.', 2),
('8ce938be-73c0-55ad-a30a-c7878de8246e', '06edcebb-36e9-51af-83f9-dfdae09ab039', 'exponent', '/ɪkˈspəʊnənt/', 'số mũ', 'The exponent of 5³ is 3.', 3),
('05a9b5dd-7211-5a43-b5d0-32d4a984f177', '8e94ce62-5264-5477-ab1b-0d28f008019f', 'triangle', '/ˈtraɪæŋɡl/', 'tam giác', 'A triangle has three sides.', 0),
('9dd4c643-53e8-583e-95e0-aaf4b13990a2', '8e94ce62-5264-5477-ab1b-0d28f008019f', 'interior angle', '/ɪnˌtɪəriər ˈæŋɡl/', 'góc trong', 'Each interior angle is 60 degrees.', 1),
('6e896ce8-9b92-5f80-92cd-d18379f53a46', '8e94ce62-5264-5477-ab1b-0d28f008019f', 'exterior angle', '/ɪkˌstɪəriər ˈæŋɡl/', 'góc ngoài', 'Find the exterior angle at C.', 2),
('96cf9126-6c7e-547d-aeee-fc565b041264', '8e94ce62-5264-5477-ab1b-0d28f008019f', 'acute triangle', '/əˌkjuːt ˈtraɪæŋɡl/', 'tam giác nhọn', 'An equilateral triangle is an acute triangle.', 3),
('b4b09fb1-5fcf-53e9-b951-c00d7680ecdf', 'd59188db-5308-5a88-b2ad-dfc4f2a817b0', 'identity', '/aɪˈdentəti/', 'hằng đẳng thức', 'This identity holds for all a and b.', 0),
('82f9f73e-fba3-5330-8129-e373c928eb20', 'd59188db-5308-5a88-b2ad-dfc4f2a817b0', 'expand', '/ɪkˈspænd/', 'khai triển', 'Expand the brackets.', 1),
('3bf0ac98-0598-5cf0-85b9-fd4ff800a882', 'd59188db-5308-5a88-b2ad-dfc4f2a817b0', 'factorise', '/ˈfæktəraɪz/', 'phân tích thành nhân tử', 'Factorise x² − 9.', 2),
('5d4b34e1-d533-5ed0-8e16-28ea4c778220', 'd59188db-5308-5a88-b2ad-dfc4f2a817b0', 'expression', '/ɪkˈspreʃn/', 'biểu thức', 'Simplify the expression.', 3),
('7ff046a5-73d3-54b1-be74-1838d172970a', '7574a538-94b1-5d29-9eb6-0f25926539f6', 'right-angled triangle', '/ˌraɪt æŋɡld ˈtraɪæŋɡl/', 'tam giác vuông', 'ABC is a right-angled triangle.', 0),
('0d48d6f7-6109-5bac-954d-faecc2143344', '7574a538-94b1-5d29-9eb6-0f25926539f6', 'hypotenuse', '/haɪˈpɒtənjuːz/', 'cạnh huyền', 'The hypotenuse is the longest side.', 1),
('97a1cde2-2dab-52b1-972a-a515d74fdc79', '7574a538-94b1-5d29-9eb6-0f25926539f6', 'leg', '/leɡ/', 'cạnh góc vuông', 'The legs are 3 cm and 4 cm.', 2),
('0aa6e974-14de-50ff-a377-fb7335676920', '7574a538-94b1-5d29-9eb6-0f25926539f6', 'converse', '/ˈkɒnvɜːs/', 'định lí đảo', 'Use the converse of the theorem.', 3),
('6a9858ff-5fd1-5244-b8a7-f3c0eed5ab26', 'f44a3e90-609a-5222-a501-f671f636f93c', 'quadratic equation', '/kwɒˌdrætɪk ɪˈkweɪʒn/', 'phương trình bậc hai', 'Solve the quadratic equation.', 0),
('fa873af2-b9e8-5073-8aae-4007e4d2e5cb', 'f44a3e90-609a-5222-a501-f671f636f93c', 'discriminant', '/dɪˈskrɪmɪnənt/', 'biệt thức', 'The discriminant is positive.', 1),
('8154c0b4-97b8-53d6-abc4-8df3babf1254', 'f44a3e90-609a-5222-a501-f671f636f93c', 'root', '/ruːt/', 'nghiệm', 'The roots are 2 and 3.', 2),
('65d2a9d9-765e-5f95-8e72-646b1f4f36e0', 'f44a3e90-609a-5222-a501-f671f636f93c', 'coefficient', '/ˌkəʊɪˈfɪʃnt/', 'hệ số', 'The coefficient of x is −5.', 3),
('a3bc96ba-885f-5cdc-bc21-42042c20a436', '9deddb85-ac11-59fd-abd0-054c98b059ad', 'sine', '/saɪn/', 'sin', 'The sine of 30 degrees is one half.', 0),
('49ba8bf4-9469-5153-96fd-0420565f10f8', '9deddb85-ac11-59fd-abd0-054c98b059ad', 'cosine', '/ˈkəʊsaɪn/', 'côsin', 'The cosine of 60 degrees is one half.', 1),
('c358222c-38eb-57b7-b164-1bc259724aed', '9deddb85-ac11-59fd-abd0-054c98b059ad', 'tangent', '/ˈtændʒənt/', 'tang', 'The tangent of 45 degrees is one.', 2),
('42f504d9-07b4-5b87-8633-573ef34fbfc7', '9deddb85-ac11-59fd-abd0-054c98b059ad', 'adjacent side', '/əˌdʒeɪsnt ˈsaɪd/', 'cạnh kề', 'Label the adjacent side.', 3)
on conflict do nothing;

insert into public.questions (id, topic_id, type, prompt_en, prompt_vi, options, difficulty, created_by, practice) values
('0362095e-68ee-5a43-b12e-8191d58b8231', 'de4da6e6-1cf5-54d2-977d-454f30eee868', 'mcq', 'What is $-8+5$?', 'Tính $-8+5$.', '["$-13$", "$-3$", "$3$", "$13$"]', 1, null, true),
('e6500e0f-8dda-513d-901a-d3bc5ff426c4', 'de4da6e6-1cf5-54d2-977d-454f30eee868', 'numeric', 'Calculate $-7-(-12)$.', 'Tính $-7-(-12)$.', '[]', 1, null, true),
('0f8c776b-294c-5b1e-a112-7c1c13103961', 'de4da6e6-1cf5-54d2-977d-454f30eee868', 'truefalse', 'The absolute value of an integer is never negative.', 'Giá trị tuyệt đối của một số nguyên không bao giờ là số âm.', '[]', 1, null, true),
('c7907322-436a-5800-b926-a698bb4ecc04', 'd520d959-d5f5-545c-9885-5bf4951bb185', 'numeric', 'Calculate $\frac{1}{4}+\frac{1}{2}$. Write your answer as a fraction or a decimal.', 'Tính $\frac{1}{4}+\frac{1}{2}$. Viết kết quả dưới dạng phân số hoặc số thập phân.', '[]', 1, null, true),
('47621305-79f0-5db7-b044-cca2fa92048e', 'd520d959-d5f5-545c-9885-5bf4951bb185', 'mcq', 'Which fraction is equal to $\frac{2}{3}$?', 'Phân số nào bằng $\frac{2}{3}$?', '["$\\frac{4}{9}$", "$\\frac{6}{9}$", "$\\frac{3}{2}$", "$\\frac{5}{6}$"]', 2, null, true),
('8f01ab52-7f54-501e-8dc5-3588847c0362', 'e9204816-1c39-55f9-8f58-eb23b625bbb1', 'mcq', 'Simplify $x^3\cdot x^4$.', 'Rút gọn $x^3\cdot x^4$.', '["$x^7$", "$x^{12}$", "$2x^7$", "$x$"]', 1, null, true),
('5e15245c-bd7a-5182-b6fc-345d23165ae1', 'e9204816-1c39-55f9-8f58-eb23b625bbb1', 'numeric', 'Calculate $\left(-\frac{1}{2}\right)^3$.', 'Tính $\left(-\frac{1}{2}\right)^3$.', '[]', 2, null, true),
('58e413c0-3a02-5f87-b0d4-7f68cb54c399', 'e9204816-1c39-55f9-8f58-eb23b625bbb1', 'truefalse', '$0.25$ is a rational number.', '$0{,}25$ là số hữu tỉ.', '[]', 1, null, true),
('4abdaab3-6260-57e8-8e72-0641848c3e0d', 'a798021e-1686-54e3-b6a2-9de63e08027d', 'numeric', 'Two angles of a triangle are $35^\circ$ and $75^\circ$. Find the third angle, in degrees.', 'Hai góc của một tam giác là $35^\circ$ và $75^\circ$. Tính góc còn lại (đơn vị: độ).', '[]', 1, null, true),
('288f0de6-7b72-54e6-bd08-a1c80d5db262', 'a798021e-1686-54e3-b6a2-9de63e08027d', 'truefalse', 'A triangle can have two obtuse angles.', 'Một tam giác có thể có hai góc tù.', '[]', 2, null, true),
('ff8c4188-c799-5500-880d-485a2771c55a', '063ea5e1-ee28-50fe-b2f1-b4e913f4642c', 'mcq', 'Expand $(x-4)^2$.', 'Khai triển $(x-4)^2$.', '["$x^2-16$", "$x^2-4x+16$", "$x^2-8x+16$", "$x^2+8x+16$"]', 1, null, true),
('dcf1aa9a-68d6-5b34-9154-bf7053217424', '063ea5e1-ee28-50fe-b2f1-b4e913f4642c', 'numeric', 'Use an identity to calculate $101^2-99^2$.', 'Dùng hằng đẳng thức để tính $101^2-99^2$.', '[]', 2, null, true),
('baa973cb-3e65-59a1-953f-782d56d6fd3b', '063ea5e1-ee28-50fe-b2f1-b4e913f4642c', 'truefalse', '$(a+b)^2=a^2+b^2$ for all numbers $a$ and $b$.', '$(a+b)^2=a^2+b^2$ với mọi số $a$ và $b$.', '[]', 1, null, true),
('a32a18f6-4107-53b0-9b16-e6da074179bc', '3a522fba-9561-58e6-be03-07b010dd880c', 'numeric', 'A right-angled triangle has legs of 9 cm and 12 cm. Find the hypotenuse, in cm.', 'Tam giác vuông có hai cạnh góc vuông 9 cm và 12 cm. Tính cạnh huyền (cm).', '[]', 1, null, true),
('9093cca4-e039-5f11-9adb-44d462b0d9bb', '3a522fba-9561-58e6-be03-07b010dd880c', 'mcq', 'Which side lengths form a right-angled triangle?', 'Bộ ba độ dài nào là ba cạnh của một tam giác vuông?', '["4, 5, 6", "8, 15, 17", "6, 7, 9", "5, 10, 12"]', 2, null, true),
('58e04fdc-dcb9-5672-8e53-3fac8d4f1cb4', '3dcc35b0-9323-5d4c-98be-e1e54abf3c56', 'numeric', 'Find the discriminant of $2x^2-3x-2=0$.', 'Tính biệt thức $\Delta$ của phương trình $2x^2-3x-2=0$.', '[]', 1, null, true),
('44a6a28d-175c-5e99-bd5a-446db92c11c8', '3dcc35b0-9323-5d4c-98be-e1e54abf3c56', 'mcq', 'What are the roots of $x^2-7x+10=0$?', 'Nghiệm của phương trình $x^2-7x+10=0$ là gì?', '["$2$ and $5$", "$-2$ and $-5$", "$1$ and $10$", "$3$ and $4$"]', 1, null, true),
('6ce718fe-5654-5a88-b316-7b1a7fcf0684', '3dcc35b0-9323-5d4c-98be-e1e54abf3c56', 'truefalse', 'The equation $x^2+x+1=0$ has two real roots.', 'Phương trình $x^2+x+1=0$ có hai nghiệm thực.', '[]', 2, null, true),
('0e0915ec-eaf0-5e99-9cab-f650504e210c', '1d439345-121e-5a1e-834e-013e6b2dd0e1', 'numeric', 'In a right-angled triangle, the side opposite $\alpha$ is 5 and the hypotenuse is 13. Find $\sin\alpha$.', 'Trong tam giác vuông, cạnh đối của góc $\alpha$ là 5, cạnh huyền là 13. Tính $\sin\alpha$.', '[]', 1, null, true),
('dbd8f632-000d-5afd-852e-67f852f78164', '1d439345-121e-5a1e-834e-013e6b2dd0e1', 'mcq', 'What is $\tan 45^\circ$?', '$\tan 45^\circ$ bằng bao nhiêu?', '["$\\frac{1}{2}$", "$\\frac{\\sqrt{3}}{2}$", "$1$", "$\\sqrt{3}$"]', 1, null, true)
on conflict do nothing;

insert into public.question_keys (question_id, answer, explanation_en, explanation_vi) values
('0362095e-68ee-5a43-b12e-8191d58b8231', '1', 'Different signs: $8-5=3$, and $-8$ has the larger absolute value, so the answer is $-3$.', 'Khác dấu: $8-5=3$, lấy dấu của $-8$ nên kết quả là $-3$.'),
('e6500e0f-8dda-513d-901a-d3bc5ff426c4', '5', '$-7-(-12)=-7+12=5$', '$-7-(-12)=-7+12=5$'),
('0f8c776b-294c-5b1e-a112-7c1c13103961', 'true', 'Absolute value is a distance from 0, so it is at least 0.', 'Giá trị tuyệt đối là khoảng cách đến 0 nên luôn không âm.'),
('c7907322-436a-5800-b926-a698bb4ecc04', '3/4', '$\frac{1}{4}+\frac{2}{4}=\frac{3}{4}$', '$\frac{1}{4}+\frac{2}{4}=\frac{3}{4}$'),
('47621305-79f0-5db7-b044-cca2fa92048e', '1', 'Multiply the numerator and the denominator by 3.', 'Nhân cả tử và mẫu với 3.'),
('8f01ab52-7f54-501e-8dc5-3588847c0362', '0', 'Add the exponents: $3+4=7$.', 'Cộng các số mũ: $3+4=7$.'),
('5e15245c-bd7a-5182-b6fc-345d23165ae1', '-1/8', 'An odd power of a negative number is negative: $-\frac{1}{8}$.', 'Lũy thừa bậc lẻ của số âm là số âm: $-\frac{1}{8}$.'),
('58e413c0-3a02-5f87-b0d4-7f68cb54c399', 'true', '$0.25=\frac{1}{4}$', '$0{,}25=\frac{1}{4}$'),
('4abdaab3-6260-57e8-8e72-0641848c3e0d', '70', '$180-35-75=70$', '$180-35-75=70$'),
('288f0de6-7b72-54e6-bd08-a1c80d5db262', 'false', 'Two obtuse angles would add up to more than $180^\circ$.', 'Tổng hai góc tù đã lớn hơn $180^\circ$.'),
('ff8c4188-c799-5500-880d-485a2771c55a', '2', '$(a-b)^2=a^2-2ab+b^2$ with $a=x$, $b=4$.', '$(a-b)^2=a^2-2ab+b^2$ với $a=x$, $b=4$.'),
('dcf1aa9a-68d6-5b34-9154-bf7053217424', '400', '$(101-99)(101+99)=2\cdot200=400$', '$(101-99)(101+99)=2\cdot200=400$'),
('baa973cb-3e65-59a1-953f-782d56d6fd3b', 'false', 'The term $2ab$ is missing.', 'Còn thiếu hạng tử $2ab$.'),
('a32a18f6-4107-53b0-9b16-e6da074179bc', '15', '$\sqrt{81+144}=\sqrt{225}=15$', '$\sqrt{81+144}=\sqrt{225}=15$'),
('9093cca4-e039-5f11-9adb-44d462b0d9bb', '1', '$8^2+15^2=64+225=289=17^2$', '$8^2+15^2=64+225=289=17^2$'),
('58e04fdc-dcb9-5672-8e53-3fac8d4f1cb4', '25', '$(-3)^2-4\cdot2\cdot(-2)=9+16=25$', '$(-3)^2-4\cdot2\cdot(-2)=9+16=25$'),
('44a6a28d-175c-5e99-bd5a-446db92c11c8', '0', '$x^2-7x+10=(x-2)(x-5)$', '$x^2-7x+10=(x-2)(x-5)$'),
('6ce718fe-5654-5a88-b316-7b1a7fcf0684', 'false', '$\Delta=1-4=-3<0$, so there are no real roots.', '$\Delta=1-4=-3<0$ nên phương trình vô nghiệm.'),
('0e0915ec-eaf0-5e99-9cab-f650504e210c', '5/13', '$\sin\alpha=\frac{\text{opposite}}{\text{hypotenuse}}=\frac{5}{13}$', '$\sin\alpha=\frac{\text{đối}}{\text{huyền}}=\frac{5}{13}$'),
('dbd8f632-000d-5afd-852e-67f852f78164', '2', 'In a right-angled isosceles triangle the opposite and adjacent sides are equal.', 'Trong tam giác vuông cân, cạnh đối và cạnh kề bằng nhau.')
on conflict do nothing;

insert into public.tests (id, title_en, title_vi, grade, duration_minutes, max_attempts, published, created_by) values
('2b1f7051-396c-5a12-8e37-a2dd337f4a71', 'Grade 6 practice test', 'Bài luyện tập lớp 6', 6, 15, 5, true, null),
('e7965dc8-f924-5598-b481-b0f487e0daa5', 'Grade 7 practice test', 'Bài luyện tập lớp 7', 7, 15, 5, true, null),
('371bd52a-6b6c-5d31-ba71-f892cbc5003d', 'Grade 8 practice test', 'Bài luyện tập lớp 8', 8, 15, 5, true, null),
('40a603c9-2c24-5dc3-9048-784a0a1d145c', 'Grade 9 practice test', 'Bài luyện tập lớp 9', 9, 15, 5, true, null)
on conflict do nothing;

insert into public.test_questions (test_id, question_id, position)
select v.t::uuid, v.q::uuid, v.n from (values
('2b1f7051-396c-5a12-8e37-a2dd337f4a71', '0362095e-68ee-5a43-b12e-8191d58b8231', 1),
('2b1f7051-396c-5a12-8e37-a2dd337f4a71', 'e6500e0f-8dda-513d-901a-d3bc5ff426c4', 2),
('2b1f7051-396c-5a12-8e37-a2dd337f4a71', '0f8c776b-294c-5b1e-a112-7c1c13103961', 3),
('2b1f7051-396c-5a12-8e37-a2dd337f4a71', 'c7907322-436a-5800-b926-a698bb4ecc04', 4),
('2b1f7051-396c-5a12-8e37-a2dd337f4a71', '47621305-79f0-5db7-b044-cca2fa92048e', 5),
('e7965dc8-f924-5598-b481-b0f487e0daa5', '8f01ab52-7f54-501e-8dc5-3588847c0362', 1),
('e7965dc8-f924-5598-b481-b0f487e0daa5', '5e15245c-bd7a-5182-b6fc-345d23165ae1', 2),
('e7965dc8-f924-5598-b481-b0f487e0daa5', '58e413c0-3a02-5f87-b0d4-7f68cb54c399', 3),
('e7965dc8-f924-5598-b481-b0f487e0daa5', '4abdaab3-6260-57e8-8e72-0641848c3e0d', 4),
('e7965dc8-f924-5598-b481-b0f487e0daa5', '288f0de6-7b72-54e6-bd08-a1c80d5db262', 5),
('371bd52a-6b6c-5d31-ba71-f892cbc5003d', 'ff8c4188-c799-5500-880d-485a2771c55a', 1),
('371bd52a-6b6c-5d31-ba71-f892cbc5003d', 'dcf1aa9a-68d6-5b34-9154-bf7053217424', 2),
('371bd52a-6b6c-5d31-ba71-f892cbc5003d', 'baa973cb-3e65-59a1-953f-782d56d6fd3b', 3),
('371bd52a-6b6c-5d31-ba71-f892cbc5003d', 'a32a18f6-4107-53b0-9b16-e6da074179bc', 4),
('371bd52a-6b6c-5d31-ba71-f892cbc5003d', '9093cca4-e039-5f11-9adb-44d462b0d9bb', 5),
('40a603c9-2c24-5dc3-9048-784a0a1d145c', '58e04fdc-dcb9-5672-8e53-3fac8d4f1cb4', 1),
('40a603c9-2c24-5dc3-9048-784a0a1d145c', '44a6a28d-175c-5e99-bd5a-446db92c11c8', 2),
('40a603c9-2c24-5dc3-9048-784a0a1d145c', '6ce718fe-5654-5a88-b316-7b1a7fcf0684', 3),
('40a603c9-2c24-5dc3-9048-784a0a1d145c', '0e0915ec-eaf0-5e99-9cab-f650504e210c', 4),
('40a603c9-2c24-5dc3-9048-784a0a1d145c', 'dbd8f632-000d-5afd-852e-67f852f78164', 5)) v(t, q, n)
where not exists (select 1 from public.test_questions tq where tq.test_id = v.t::uuid);

insert into public.projects (id, title_en, title_vi, brief_en, brief_vi, grade, rubric, published, created_by) values
('e85015b3-033d-5ed5-b244-3cff702b8340', 'Temperatures around the world', 'Nhiệt độ khắp thế giới', 'Choose five cities, including one with a temperature below zero in winter. Record one temperature for each city and its source.

- Show the temperatures on a number line.
- Find the difference between the warmest and the coldest city.
- Write five English sentences that use the words **integer**, **negative** and **difference**.', 'Chọn năm thành phố, trong đó có ít nhất một thành phố có nhiệt độ dưới 0 vào mùa đông. Ghi lại nhiệt độ của mỗi thành phố và nguồn số liệu.

- Biểu diễn các nhiệt độ trên trục số.
- Tính chênh lệch giữa nơi nóng nhất và nơi lạnh nhất.
- Viết năm câu tiếng Anh có dùng các từ **integer**, **negative**, **difference**.', 6, '[{"en": "Mathematical accuracy", "vi": "Độ chính xác toán học", "max": 4}, {"en": "Use of English", "vi": "Sử dụng tiếng Anh", "max": 3}, {"en": "Presentation", "vi": "Trình bày", "max": 3}]', true, null),
('e32dacab-85f2-54b6-842e-bfc6aa298cb7', 'Triangles in Ha Long', 'Tam giác ở Hạ Long', 'Photograph or sketch three triangles you can see in buildings, bridges or boats in Ha Long.

- Measure or estimate the angles of each triangle.
- Check that the angles add up to $180^\circ$ and explain any error.
- Classify each triangle in English.', 'Chụp ảnh hoặc vẽ lại ba hình tam giác em thấy ở các tòa nhà, cây cầu hoặc con thuyền tại Hạ Long.

- Đo hoặc ước lượng các góc của mỗi tam giác.
- Kiểm tra tổng ba góc bằng $180^\circ$ và giải thích sai số nếu có.
- Phân loại từng tam giác bằng tiếng Anh.', 7, '[{"en": "Mathematical accuracy", "vi": "Độ chính xác toán học", "max": 4}, {"en": "Use of English", "vi": "Sử dụng tiếng Anh", "max": 3}, {"en": "Presentation", "vi": "Trình bày", "max": 3}]', true, null),
('7dec4856-c12a-5567-a387-8947ca2e5010', 'Is the corner square?', 'Góc này có vuông không?', 'Builders use 3-4-5 triangles to check right angles. Test three corners at home or at school.

- Measure along both sides of each corner and measure the diagonal.
- Use the converse of Pythagoras'' theorem to decide whether each corner is square.
- Present your method and your results in English.', 'Thợ xây dùng tam giác 3-4-5 để kiểm tra góc vuông. Hãy kiểm tra ba góc tường ở nhà hoặc ở trường.

- Đo dọc theo hai cạnh của mỗi góc và đo đường chéo.
- Dùng định lí Pythagore đảo để kết luận góc đó có vuông không.
- Trình bày cách làm và kết quả bằng tiếng Anh.', 8, '[{"en": "Mathematical accuracy", "vi": "Độ chính xác toán học", "max": 4}, {"en": "Use of English", "vi": "Sử dụng tiếng Anh", "max": 3}, {"en": "Presentation", "vi": "Trình bày", "max": 3}]', true, null),
('c2d91265-b0c7-55d8-9fe8-e4d28449b535', 'How tall is it?', 'Nó cao bao nhiêu?', 'Find the height of a building or a tree without climbing it.

- Make a simple clinometer and measure the angle of elevation $\alpha$ from a known distance $d$.
- Use $h=d\tan\alpha+\text{eye height}$.
- Repeat from a second distance, compare the results and discuss the error in English.', 'Tính chiều cao của một tòa nhà hoặc cái cây mà không cần trèo lên.

- Làm một dụng cụ đo góc đơn giản và đo góc nâng $\alpha$ từ khoảng cách $d$ đã biết.
- Dùng công thức $h=d\tan\alpha+\text{chiều cao tầm mắt}$.
- Đo lại từ một khoảng cách khác, so sánh kết quả và nhận xét sai số bằng tiếng Anh.', 9, '[{"en": "Mathematical accuracy", "vi": "Độ chính xác toán học", "max": 4}, {"en": "Use of English", "vi": "Sử dụng tiếng Anh", "max": 3}, {"en": "Presentation", "vi": "Trình bày", "max": 3}]', true, null)
on conflict do nothing;

commit;
