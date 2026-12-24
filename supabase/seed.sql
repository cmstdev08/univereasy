-- ============================================================================
-- ECON STUDY — Rich Vietnamese Seed Data (Idempotent)
-- ============================================================================
-- Includes:
--   1. 17 University Economics / Management / Business / Finance / Marketing subjects
--   2. 8 Comprehensive Chapters for Quản trị học (QTH)
--   3. 26 Approved Questions + 1:1 question_solutions covering all 8 question types
--   4. 4 Configured Sample Exams (TP1, TP2, TP3, Final) for QTH with explicit chapter_ids
--   5. 18 Glossary Terms
--   6. 18 Public Flashcards
--   7. 8 Achievement Badges
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 17 Subjects (Deterministic UUIDs)
-- ----------------------------------------------------------------------------
INSERT INTO public.subjects (id, code, name, slug, category, credits, description, icon, sort_order, is_active)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'QTH', 'Quản trị học', 'quan-tri-hoc', 'Quản trị', 3, 'Nền tảng về bản chất quản trị, môi trường tổ chức, ra quyết định và 4 chức năng hoạch định, tổ chức, lãnh đạo, kiểm soát.', 'Briefcase', 1, true),
  ('10000000-0000-4000-8000-000000000002', 'KTVM1', 'Kinh tế vi mô', 'kinh-te-vi-mo', 'Kinh tế học', 3, 'Phân tích hành vi người tiêu dùng, doanh nghiệp, cung cầu, độ co giãn và cấu trúc thị trường.', 'TrendingUp', 2, true),
  ('10000000-0000-4000-8000-000000000003', 'KTVM2', 'Kinh tế vĩ mô', 'kinh-te-vi-mo-2', 'Kinh tế học', 3, 'Tổng sản phẩm quốc nội, lạm phát, thất nghiệp, chính sách tài khóa, tiền tệ và mô hình IS-LM/AD-AS.', 'Globe', 3, true),
  ('10000000-0000-4000-8000-000000000004', 'KTL', 'Kinh tế lượng', 'kinh-te-luong', 'Định lượng', 3, 'Mô hình hồi quy tuyến tính OLS, kiểm định giả thuyết, đa cộng tuyến, phương sai sai số thay đổi và tự tương quan.', 'LineChart', 4, true),
  ('10000000-0000-4000-8000-000000000005', 'NLKT', 'Nguyên lý kế toán', 'nguyen-ly-ke-toan', 'Kế toán', 3, 'Đối tượng kế toán, phương trình kế toán cơ bản, hệ thống tài khoản, định khoản và báo cáo tài chính.', 'Calculator', 5, true),
  ('10000000-0000-4000-8000-000000000006', 'KTTC', 'Kế toán tài chính', 'ke-toan-tai-chinh', 'Kế toán', 4, 'Hạch toán tiền, hàng tồn kho, tài sản cố định, công nợ, doanh thu, chi phí và lập BCTC theo chuẩn mực.', 'FileSpreadsheet', 6, true),
  ('10000000-0000-4000-8000-000000000007', 'TCDN', 'Tài chính doanh nghiệp', 'tai-chinh-doanh-nghiep', 'Tài chính', 3, 'Giá trị thời gian của tiền, định giá chứng khoán, chi phí sử dụng vốn WACC, thẩm định dự án NPV/IRR.', 'Landmark', 7, true),
  ('10000000-0000-4000-8000-000000000008', 'TTTC', 'Thị trường tài chính & Các định chế tài chính', 'thi-truong-tai-chinh', 'Tài chính', 3, 'Cấu trúc thị trường tiền tệ, thị trường vốn, ngân hàng thương mại, bảo hiểm và ngân hàng trung ương.', 'Building2', 8, true),
  ('10000000-0000-4000-8000-000000000009', 'QTNL', 'Quản trị nguồn nhân lực', 'quan-tri-nguon-nhan-luc', 'Quản trị', 3, 'Hoạch định nhân lực, tuyển dụng, đào tạo phát triển, đánh giá KPI và hệ thống đãi ngộ.', 'Users', 9, true),
  ('10000000-0000-4000-8000-000000000010', 'MKT', 'Marketing căn bản', 'marketing-can-ban', 'Marketing', 3, 'Hành vi khách hàng, phân khúc thị trường STP, nghiên cứu marketing và phối thức 4P/7P.', 'Megaphone', 10, true),
  ('10000000-0000-4000-8000-000000000011', 'QTCL', 'Quản trị chiến lược', 'quan-tri-chien-luoc', 'Quản trị', 3, 'Phân tích PESTEL, 5 áp lực cạnh tranh Porter, SWOT, lợi thế cạnh tranh và thực thi chiến lược.', 'Compass', 11, true),
  ('10000000-0000-4000-8000-000000000012', 'QTVH', 'Quản trị vận hành & Chuỗi cung ứng', 'quan-tri-van-hanh', 'Vận hành', 3, 'Thiết kế quy trình, hoạch định công suất, EOQ, MRP, Lean/Six Sigma và quản trị logistics.', 'Truck', 12, true),
  ('10000000-0000-4000-8000-000000000013', 'KDQT', 'Kinh doanh quốc tế', 'kinh-doanh-quoc-te', 'Kinh doanh', 3, 'Toàn cầu hóa, lý thuyết thương mại, tỷ giá hối đoái, phương thức thâm nhập thị trường quốc tế.', 'Plane', 13, true),
  ('10000000-0000-4000-8000-000000000014', 'PLKD', 'Pháp luật đại cương & Luật Kinh doanh', 'phap-luat-kinh-doanh', 'Pháp luật', 3, 'Nhà nước và pháp luật, loại hình doanh nghiệp, hợp đồng thương mại và giải quyết tranh chấp.', 'Scale', 14, true),
  ('10000000-0000-4000-8000-000000000015', 'XSTK', 'Xác suất thống kê trong Kinh tế', 'xac-suat-thong-ke', 'Định lượng', 3, 'Biến ngẫu nhiên, phân phối xác suất, ước lượng khoảng tin cậy và kiểm định giả thuyết thống kê.', 'BarChart3', 15, true),
  ('10000000-0000-4000-8000-000000000016', 'QTTC', 'Quản trị tài chính', 'quan-tri-tai-chinh', 'Tài chính', 3, 'Phân tích tỷ số tài chính, quản trị vốn lưu động, đòn bẩy kinh doanh/tài chính và chính sách cổ tức.', 'Wallet', 16, true),
  ('10000000-0000-4000-8000-000000000017', 'KSDN', 'Khởi sự doanh nghiệp & Đổi mới sáng tạo', 'khoi-su-doanh-nghiep', 'Kinh doanh', 2, 'Tư duy thiết kế, Business Model Canvas, Lean Startup, định giá startup và gọi vốn.', 'Rocket', 17, true)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. 8 Chapters for Quản trị học (QTH)
-- ----------------------------------------------------------------------------
INSERT INTO public.chapters (
  id, subject_id, chapter_number, title, summary, theory_markdown,
  key_points, concepts, formulas, examples, review_questions, exercises, sort_order
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    1,
    'Tổng quan về Quản trị học và Nhà quản trị',
    'Giới thiệu khái niệm quản trị, hiệu suất và hiệu quả, các chức năng cơ bản, cấp bậc và vai trò của nhà quản trị.',
    E'## 1. Khái niệm và bản chất của Quản trị\n\n**Quản trị** là quá trình hoạch định, tổ chức, lãnh đạo và kiểm soát các nguồn lực (nhân lực, tài chính, vật lực, thông tin) của tổ chức nhằm đạt được mục tiêu đã định một cách **có hiệu suất** và **có hiệu quả**.\n\n- **Hiệu suất (Efficiency)**: Làm đúng cách (*doing things right*) — tối thiểu hóa đầu vào trên một đơn vị đầu ra.\n- **Hiệu quả (Effectiveness)**: Làm đúng việc (*doing the right things*) — mức độ đạt được mục tiêu đề ra.\n\n## 2. Cấp bậc và kỹ năng nhà quản trị (Robert Katz)\n\n| Cấp bậc | Kỹ năng kỹ thuật | Kỹ năng nhân sự | Kỹ năng tư duy |\n| :--- | :--- | :--- | :--- |\n| Quản trị cấp cơ sở | Cao | Cao | Thấp |\n| Quản trị cấp trung | Trung bình | Cao | Trung bình |\n| Quản trị cấp cao | Thấp | Cao | Rất cao |\n\n## 3. 10 vai trò của nhà quản trị (Henry Mintzberg)\n\n1. **Nhóm vai trò tương tác (Interpersonal)**: Đại diện, Lãnh đạo, Liên lạc.\n2. **Nhóm vai trò thông tin (Informational)**: Thu thập, Truyền đạt, Phát ngôn.\n3. **Nhóm vai trò quyết định (Decisional)**: Doanh nhân, Giải quyết xáo trộn, Phân bổ nguồn lực, Đàm phán.',
    '["Phân biệt rõ Hiệu suất (Efficiency) và Hiệu quả (Effectiveness).", "4 chức năng quản trị kinh điển: Hoạch định - Tổ chức - Lãnh đạo - Kiểm soát.", "3 nhóm kỹ năng của Robert Katz và tỷ trọng thay đổi theo cấp bậc.", "10 vai trò nhà quản trị của Henry Mintzberg chia thành 3 nhóm."]'::jsonb,
    '[{"term":"Quản trị (Management)","definition":"Quá trình làm việc cùng và thông qua người khác để đạt mục tiêu tổ chức một cách hiệu suất và hiệu quả."},{"term":"Hiệu suất (Efficiency)","definition":"Tỷ lệ giữa kết quả đầu ra và chi phí nguồn lực đầu vào."},{"term":"Hiệu quả (Effectiveness)","definition":"Mức độ hoàn thành các mục tiêu đã đề ra của tổ chức."}]'::jsonb,
    '[{"name":"Chỉ số Hiệu suất (Productivity)","latex":"\\text{Hiệu suất} = \\frac{\\text{Đầu ra (Output)}}{\\text{Đầu vào (Input)}}","description":"Đánh giá mức độ tiết kiệm nguồn lực khi thực hiện công việc."}]'::jsonb,
    '[{"title":"Ví dụ tại doanh nghiệp sản xuất","content":"Một xưởng may cải tiến chuyền giúp giảm 15% lượng vải hao hụt (tăng hiệu suất), nhưng lại may sai mẫu thị trường không tiêu thụ được (giảm hiệu quả). Nhà quản trị giỏi phải cân bằng cả hai."}]'::jsonb,
    '["Tại sao kỹ năng nhân sự lại quan trọng ngang nhau ở cả 3 cấp bậc quản trị?", "Phân tích sự khác biệt giữa vai trò Người đại diện và Người phát ngôn theo Mintzberg."]'::jsonb,
    '[{"question":"Liệt kê 3 tình huống thực tế minh họa cho nhóm vai trò quyết định của Giám đốc chi nhánh ngân hàng.","hint":"Gắn với vai trò doanh nhân, giải quyết xáo trộn và phân bổ nguồn lực."}]'::jsonb,
    1
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    2,
    'Sự phát triển của các tư tưởng Quản trị',
    'Hệ thống hóa các trường phái quản trị cổ điển, tâm lý xã hội, định lượng, hệ thống và ngẫu nhiên.',
    E'## 1. Trường phái Quản trị Cổ điển\n\n- **Quản trị khoa học (Frederick W. Taylor)**: Chuẩn hóa thao tác, nghiên cứu thời gian và chuyển động, trả lương theo sản phẩm.\n- **Quản trị hành chính (Henri Fayol)**: Đề xuất 14 nguyên tắc quản trị (phân công lao động, thống nhất mệnh lệnh, quyền hạn đi đôi với trách nhiệm...).\n- **Tổ chức quan liêu (Max Weber)**: Phân cấp rõ ràng, quy tắc thành văn, tuyển dụng theo năng lực.\n\n## 2. Trường phái Tâm lý - Xã hội (Hành vi)\n\n- **Thí nghiệm Hawthorne (Elton Mayo)**: Năng suất lao động chịu ảnh hưởng lớn bởi sự quan tâm của cấp trên, quan hệ nhóm phi chính thức và tinh thần làm việc.\n- **Thuyết X & Thuyết Y (Douglas McGregor)**: Thuyết X giả định con người lười biếng, cần kiểm soát chặt; Thuyết Y tin con người chủ động, sáng tạo khi được trao quyền.\n\n## 3. Tiếp cận Hiện đại\n\n- **Quản trị định lượng**: Ứng dụng toán học, thống kê, tối ưu hóa và mô phỏng vào ra quyết định.\n- **Tiếp cận Hệ thống & Ngẫu nhiên (Contingency)**: Không có một mô hình quản trị duy nhất đúng cho mọi tình huống.',
    '["Frederick Taylor là cha đẻ của Quản trị khoa học.", "Henri Fayol nổi tiếng với 14 nguyên tắc quản trị hành chính.", "Thí nghiệm Hawthorne mở đầu cho trường phái Tâm lý - Xã hội.", "Thuyết ngẫu nhiên khẳng định cách quản trị phụ thuộc vào bối cảnh cụ thể."]'::jsonb,
    '[{"term":"Thống nhất mệnh lệnh","definition":"Mỗi nhân viên chỉ nên nhận mệnh lệnh trực tiếp từ một cấp trên duy nhất (Fayol)."},{"term":"Hiệu ứng Hawthorne","definition":"Hiện tượng người lao động thay đổi hành vi và năng suất khi biết mình đang được quan sát và quan tâm."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Ứng dụng Thuyết X và Y trong thực tiễn","content":"Trong dây chuyền sản xuất đòi hỏi kỷ luật an toàn nghiêm ngặt, nhà quản trị thường áp dụng kiểm soát chặt (gần Thuyết X), còn trong đội ngũ R&D công nghệ thì áp dụng trao quyền và tự chủ (Thuyết Y)."}]'::jsonb,
    '["So sánh điểm giống và khác nhau giữa Taylor và Fayol.", "Tại sao tiếp cận hệ thống xem doanh nghiệp là một hệ thống mở?"]'::jsonb,
    '[{"question":"Phân tích 3 nguyên tắc trong 14 nguyên tắc của Henri Fayol còn giữ nguyên giá trị trong doanh nghiệp hiện đại.","hint":"Tham khảo nguyên tắc phân công lao động, thống nhất chỉ huy và công bằng."}]'::jsonb,
    2
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    3,
    'Môi trường tổ chức và Văn hóa doanh nghiệp',
    'Phân tích môi trường vĩ mô (PESTEL), môi trường vi mô (5 áp lực Porter), môi trường nội bộ và văn hóa tổ chức.',
    E'## 1. Phân loại môi trường tổ chức\n\n- **Môi trường vĩ mô (Tổng quát) — PESTEL**: Chính trị (Political), Kinh tế (Economic), Xã hội (Social), Công nghệ (Technological), Môi trường tự nhiên (Environmental), Pháp lý (Legal).\n- **Môi trường vi mô (Ngành) — 5 áp lực của Michael Porter**:\n  1. Đối thủ cạnh tranh hiện tại\n  2. Nguy cơ từ đối thủ tiềm ẩn\n  3. Quyền thương lượng của nhà cung cấp\n  4. Quyền thương lượng của khách hàng\n  5. Đe dọa từ sản phẩm thay thế\n- **Môi trường nội bộ**: Nguồn nhân lực, tài chính, công nghệ, R&D, thương hiệu và văn hóa doanh nghiệp.\n\n## 2. Văn hóa tổ chức (Edgar Schein)\n\nGồm 3 tầng lớp: (1) Cấu trúc hữu hình (logo, đồng phục, nghi lễ), (2) Giá trị được tuyên bố (tầm nhìn, sứ mệnh, giá trị cốt lõi), (3) Các ngầm định nền tảng.',
    '["Mô hình PESTEL phân tích 6 nhóm yếu tố môi trường vĩ mô.", "Mô hình 5 áp lực cạnh tranh của Michael Porter đánh giá sức hấp dẫn của ngành.", "Văn hóa tổ chức gồm 3 cấp độ theo Edgar Schein."]'::jsonb,
    '[{"term":"PESTEL","definition":"Công cụ phân tích 6 yếu tố vĩ mô: Chính trị, Kinh tế, Xã hội, Công nghệ, Môi trường, Pháp lý."},{"term":"Văn hóa doanh nghiệp","definition":"Hệ thống các giá trị, niềm tin, chuẩn mực được chia sẻ và chi phối hành vi thành viên trong tổ chức."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Áp dụng 5 áp lực Porter cho ngành bán lẻ cà phê chuỗi","content":"Rào cản gia nhập ngành thấp khiến nguy cơ đối thủ mới cao, sản phẩm thay thế phong phú (trà sữa, nước đóng chai) và quyền lực khách hàng cao nhờ chi phí chuyển đổi gần bằng 0."}]'::jsonb,
    '["Phân biệt môi trường vĩ mô và môi trường vi mô.", "Làm thế nào văn hóa doanh nghiệp mạnh có thể trở thành rào cản khi chuyển đổi số?"]'::jsonb,
    '[{"question":"Thực hiện phân tích ngắn PESTEL cho một doanh nghiệp thương mại điện tử tại Việt Nam.","hint":"Chú ý yếu tố hạ tầng thanh toán số (Công nghệ) và Luật bảo vệ quyền lợi người tiêu dùng (Pháp lý)."}]'::jsonb,
    3
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    4,
    'Ra quyết định quản trị',
    'Quy trình ra quyết định hợp lý 8 bước, điều kiện chắc chắn/rủi ro/bất định và các thiên kiến nhận thức.',
    E'## 1. Quy trình ra quyết định hợp lý\n\n1. Xác định vấn đề\n2. Xác định tiêu chí quyết định\n3. Phân bổ trọng số cho các tiêu chí\n4. Phát triển các phương án\n5. Đánh giá các phương án\n6. Lựa chọn phương án tối ưu\n7. Thực thi phương án đã chọn\n8. Đánh giá hiệu quả quyết định\n\n## 2. Điều kiện ra quyết định\n\n- **Chắc chắn (Certainty)**: Biết trước kết quả của từng phương án.\n- **Rủi ro (Risk)**: Ước lượng được xác suất xảy ra của các trạng thái (tính Giá trị kỳ vọng $EMV$).\n- **Bất định (Uncertainty)**: Không biết xác suất; dùng tiêu chuẩn Maximax, Maximin hoặc Minimax Regret.',
    '["Phân biệt quyết định theo chương trình (lặp lại) và không theo chương trình (mới, phức tạp).", "Công thức Giá trị tiền tệ kỳ vọng EMV trong điều kiện rủi ro.", "Mô hình hợp lý giới hạn (Bounded Rationality) của Herbert Simon hướng tới phương án thỏa mãn."]'::jsonb,
    '[{"term":"Hợp lý giới hạn (Bounded Rationality)","definition":"Do giới hạn thông tin và thời gian, nhà quản trị chọn phương án thỏa mãn (satisficing) thay vì tối ưu tuyệt đối."}]'::jsonb,
    '[{"name":"Giá trị kỳ vọng (EMV)","latex":"EMV = \\sum_{i=1}^{n} P_i \\times V_i","description":"P_i là xác suất xảy ra trạng thái i; V_i là kết quả tài chính tương ứng."}]'::jsonb,
    '[{"title":"Tính EMV lựa chọn dự án","content":"Dự án A có 60% cơ hội lãi 500 triệu và 40% cơ hội lỗ 100 triệu => EMV = 0.6*500 + 0.4*(-100) = 260 triệu đồng."}]'::jsonb,
    '["Khi nào nhà quản trị nên dùng phương pháp Động não (Brainstorming) và kỹ thuật Delphi?", "Nêu 3 thiên kiến nhận thức phổ biến khi ra quyết định."]'::jsonb,
    '[{"question":"Một cửa hàng cân nhắc nhập lô hàng: nếu thị trường tốt (xác suất 0.7) lãi 120 triệu, nếu xấu (0.3) lỗ 40 triệu. Tính EMV.","hint":"Áp dụng công thức EMV = 0.7*120 + 0.3*(-40)."}]'::jsonb,
    4
  ),
  (
    '20000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    5,
    'Chức năng Hoạch định',
    'Vai trò của hoạch định, mục tiêu SMART, quản trị theo mục tiêu MBO, ma trận SWOT và hoạch định chiến lược.',
    E'## 1. Khái niệm và hệ thống mục tiêu\n\n**Hoạch định** là quá trình thiết lập mục tiêu và xác định phương thức tốt nhất để đạt mục tiêu đó.\n\n- Nguyên tắc đặt mục tiêu **SMART**: Specific (Cụ thể), Measurable (Đo lường được), Achievable (Khả thi), Relevant (Phù hợp), Time-bound (Có thời hạn).\n- **MBO (Management by Objectives — Peter Drucker)**: Quản trị theo mục tiêu với sự tham gia thiết lập mục tiêu từ cấp dưới và đánh giá theo kết quả đạt được.\n\n## 2. Công cụ hoạch định chiến lược\n\n- **Ma trận SWOT**: Kết hợp Điểm mạnh (S), Điểm yếu (W) bên trong với Cơ hội (O), Thách thức (T) bên ngoài để hình thành chiến lược SO, WO, ST, WT.\n- **3 chiến lược cạnh tranh tổng quát (Porter)**: Dẫn đầu chi phí, Khác biệt hóa, Tập trung.',
    '["Hoạch định là chức năng nền tảng định hướng cho Tổ chức, Lãnh đạo và Kiểm soát.", "Mục tiêu chuẩn phải thỏa mãn 5 tiêu chí SMART.", "MBO nhấn mạnh sự đồng thuận mục tiêu giữa cấp trên và cấp dưới."]'::jsonb,
    '[{"term":"MBO","definition":"Phương pháp quản trị mà mục tiêu cụ thể được thống nhất chung giữa cấp trên và nhân viên, làm cơ sở đánh giá định kỳ."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Chuyển mục tiêu chung thành SMART","content":"Thay vì nói \"Tăng doanh số năm tới\", mục tiêu SMART là: \"Tăng doanh thu kênh online thêm 25% trong Quý 3/2026 so với cùng kỳ năm trước\"."}]'::jsonb,
    '["Phân biệt kế hoạch chiến lược và kế hoạch tác nghiệp.", "Tại sao quá trình hoạch định vẫn có giá trị ngay cả khi môi trường thay đổi nhanh?"]'::jsonb,
    '[{"question":"Xây dựng 1 chiến lược SO và 1 chiến lược WT cho một thương hiệu thời trang Việt muốn mở rộng xuất khẩu.","hint":"SO tận dụng điểm mạnh để nắm bắt cơ hội; WT giảm điểm yếu để né tránh rủi ro."}]'::jsonb,
    5
  ),
  (
    '20000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000001',
    6,
    'Chức năng Tổ chức',
    'Chuyên môn hóa, tầm hạn quản trị, tập quyền và phân quyền, các mô hình cơ cấu tổ chức.',
    E'## 1. Các nguyên tắc thiết kế cơ cấu tổ chức\n\n- **Chuyên môn hóa công việc**: Chia nhỏ nhiệm vụ để tăng thành thạo.\n- **Tầm hạn quản trị (Span of Control)**: Số lượng nhân viên cấp dưới báo cáo trực tiếp cho một nhà quản trị. Tầm hạn rộng tạo cơ cấu phẳng; tầm hạn hẹp tạo cơ cấu cao.\n- **Tập quyền vs Phân quyền & Ủy quyền**: Trao quyền ra quyết định xuống cấp thấp hơn để tăng tính linh hoạt.\n\n## 2. Các mô hình cơ cấu tổ chức phổ biến\n\n1. **Cơ cấu chức năng**: Nhóm theo chuyên môn (Marketing, Tài chính, Nhân sự).\n2. **Cơ cấu theo sản phẩm / khu vực / khách hàng**: Phù hợp doanh nghiệp đa ngành, đa thị trường.\n3. **Cơ cấu ma trận (Matrix)**: Kết hợp chức năng và dự án — nhân viên có 2 cấp trên (vi phạm nhẹ nguyên tắc thống nhất mệnh lệnh nhưng tối ưu nguồn lực chuyên gia).',
    '["Tầm hạn quản trị tỷ lệ nghịch với số tầng nấc trung gian trong tổ chức.", "Ủy quyền hiệu quả phải gắn liền quyền hạn với trách nhiệm tương xứng.", "Cơ cấu ma trận phá vỡ nguyên tắc thống nhất mệnh lệnh nhưng tăng linh hoạt dự án."]'::jsonb,
    '[{"term":"Tầm hạn quản trị (Span of Control)","definition":"Số lượng thuộc cấp trực tiếp mà một nhà quản trị có thể điều hành hữu hiệu."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Lựa chọn cơ cấu cho công ty phần mềm","content":"Công ty phát triển đồng thời 4 sản phẩm SaaS thường dùng cơ cấu ma trận: kỹ sư thuộc phòng Kỹ thuật nhưng được phân công vào từng đội sản phẩm cụ thể."}]'::jsonb,
    '["Những yếu tố nào quyết định tầm hạn quản trị rộng hay hẹp?", "Phân biệt phân quyền và ủy quyền."]'::jsonb,
    '[{"question":"So sánh ưu nhược điểm của cơ cấu chức năng và cơ cấu ma trận.","hint":"Xét trên tiêu chí phối hợp liên phòng ban, chi phí quản lý và xung đột quyền lực."}]'::jsonb,
    6
  ),
  (
    '20000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000001',
    7,
    'Chức năng Lãnh đạo và Động viên',
    'Quyền lực lãnh đạo, các phong cách lãnh đạo, thuyết nhu cầu Maslow, Hai nhân tố Herzberg và Kỳ vọng Vroom.',
    E'## 1. Quyền lực và Phong cách lãnh đạo\n\n- **5 nguồn quyền lực (French & Raven)**: Hợp pháp, Khen thưởng, Trừng phạt, Chuyên môn, Tham chiếu (Uy tín).\n- **Phong cách lãnh đạo (Kurt Lewin)**: Độc đoán, Dân chủ, Tự do.\n\n## 2. Các học thuyết động viên\n\n- **Tháp nhu cầu Maslow**: Sinh lý -> An toàn -> Xã hội -> Được tôn trọng -> Tự thể hiện.\n- **Thuyết Hai nhân tố (Herzberg)**:\n  - *Nhân tố duy trì (Hygiene)*: Lương cơ bản, điều kiện làm việc, chính sách (nếu thiếu gây bất mãn, đủ chỉ giúp không bất mãn).\n  - *Nhân tố động viên (Motivators)*: Thành tựu, công nhận, cơ hội thăng tiến (tạo động lực thực sự).\n- **Thuyết Kỳ vọng (Victor Vroom)**: $M = E \\times I \\times V$.',
    '["Phân biệt Quản lý (tập trung hệ thống, ổn định) và Lãnh đạo (tạo tầm nhìn, truyền cảm hứng).", "Tháp Maslow có 5 bậc từ nhu cầu cơ bản đến tự thể hiện.", "Herzberg phân biệt nhân tố duy trì và nhân tố động viên."]'::jsonb,
    '[{"term":"Nhân tố duy trì (Herzberg)","definition":"Các yếu tố môi trường công việc giúp ngăn ngừa sự bất mãn nhưng bản thân chúng không tạo ra động lực cao dài hạn."}]'::jsonb,
    '[{"name":"Động lực theo Thuyết Kỳ vọng Vroom","latex":"M = E \\times I \\times V","description":"E: Kỳ vọng (nỗ lực->kết quả); I: Công cụ (kết quả->phần thưởng); V: Giá trị phần thưởng."}]'::jsonb,
    '[{"title":"Áp dụng thuyết Vroom","content":"Nếu nhân viên tin rằng làm tốt sẽ được thưởng (I cao), nỗ lực sẽ làm tốt (E cao), nhưng phần thưởng là phiếu giảm giá không hấp dẫn họ (V = 0), thì động lực M = 0."}]'::jsonb,
    '["Tại sao lương thưởng cơ bản lại được Herzberg xếp vào nhóm nhân tố duy trì?", "Khi nào phong cách lãnh đạo độc đoán mang lại hiệu quả cao nhất?"]'::jsonb,
    '[{"question":"Đề xuất gói giải pháp tạo động lực phi tài chính cho nhân viên Gen Z dựa trên tháp Maslow và Herzberg.","hint":"Nhấn mạnh sự công nhận, tự chủ công việc và cơ hội học hỏi."}]'::jsonb,
    7
  ),
  (
    '20000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000001',
    8,
    'Chức năng Kiểm soát',
    'Quy trình kiểm soát 4 bước, kiểm soát lường trước/đồng thời/phản hồi, KPI và Thẻ điểm cân bằng (BSC).',
    E'## 1. Quy trình kiểm soát cơ bản\n\n1. Thiết lập các tiêu chuẩn (KPI, định mức, ngân sách)\n2. Đo lường kết quả thực tế\n3. So sánh kết quả thực tế với tiêu chuẩn để phát hiện sai lệch\n4. Thực hiện hành động điều chỉnh (hoặc điều chỉnh tiêu chuẩn nếu bất hợp lý)\n\n## 2. Phân loại kiểm soát theo thời điểm\n\n- **Kiểm soát lường trước (Feedforward)**: Ngăn ngừa sai sót trước khi hoạt động diễn ra (VD: kiểm tra nguyên vật liệu đầu vào, đào tạo nhân viên trước khi đứng quầy).\n- **Kiểm soát đồng thời (Concurrent)**: Giám sát ngay trong quá trình thực hiện.\n- **Kiểm soát phản hồi (Feedback)**: Đánh giá sau khi kết thúc quá trình.\n\n## 3. Thẻ điểm cân bằng (Balanced Scorecard — Kaplan & Norton)\n\nĐo lường hiệu quả tổ chức qua 4 khía cạnh: Tài chính, Khách hàng, Quy trình nội bộ, Học hỏi & Phát triển.',
    '["Kiểm soát khép kín chu trình quản trị và cung cấp đầu vào cho chu trình hoạch định mới.", "Kiểm soát lường trước chủ động phòng ngừa sai lệch trước khi tổn thất xảy ra.", "Thẻ điểm cân bằng BSC kết hợp thước đo tài chính và phi tài chính trên 4 phương diện."]'::jsonb,
    '[{"term":"Kiểm soát lường trước","definition":"Hình thức kiểm soát tập trung vào nguồn lực đầu vào nhằm ngăn ngừa vấn đề phát sinh."}]'::jsonb,
    '[{"name":"Độ lệch kiểm soát","latex":"\\Delta = \\text{Kết quả thực tế} - \\text{Tiêu chuẩn đề ra}","description":"Đánh giá mức sai lệch nằm trong hay ngoài vùng dung sai cho phép."}]'::jsonb,
    '[{"title":"Ví dụ 3 loại kiểm soát tại chuỗi F&B","content":"Kiểm tra hạn sử dụng nguyên liệu lúc nhập kho là lường trước; quản lý ca quan sát thao tác pha chế là đồng thời; khảo sát điểm CSAT cuối tuần là phản hồi."}]'::jsonb,
    '["Tại sao kiểm soát lường trước thường khó thiết kế nhưng tiết kiệm chi phí nhất?", "Nêu 4 khía cạnh của Thẻ điểm cân bằng (BSC)."]'::jsonb,
    '[{"question":"Thiết kế 4 chỉ số KPI đại diện cho 4 khía cạnh BSC của một trung tâm đào tạo kỹ năng mềm.","hint":"Mỗi khía cạnh 1 chỉ số đo lường được rõ ràng."}]'::jsonb,
    8
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. 26 Approved Questions + 1:1 question_solutions (All 8 Question Types)
-- ----------------------------------------------------------------------------
INSERT INTO public.questions (
  id, subject_id, chapter_id, question_type, difficulty, status,
  stem, options, media_path, formula_latex, case_context, tags, content_hash
)
VALUES
  -- QTH Chapter 1 (2 questions)
  (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'single_choice',
    'easy',
    'approved',
    'Theo Robert Katz, kỹ năng nào giữ tỷ trọng quan trọng nhất đối với nhà quản trị cấp cao?',
    '[{"key":"A","text":"Kỹ năng kỹ thuật (Technical skills)"},{"key":"B","text":"Kỹ năng tư duy / nhận thức (Conceptual skills)"},{"key":"C","text":"Kỹ năng thao tác vận hành máy móc"},{"key":"D","text":"Kỹ năng ghi chép hành chính"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-1', 'katz'],
    'seed-qth-01'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'multiple_choice',
    'medium',
    'approved',
    'Theo Henry Mintzberg, những vai trò nào sau đây thuộc nhóm vai trò Thông tin (Informational roles) của nhà quản trị?',
    '[{"key":"A","text":"Người thu thập thông tin (Monitor)"},{"key":"B","text":"Người đàm phán (Negotiator)"},{"key":"C","text":"Người truyền đạt thông tin (Disseminator)"},{"key":"D","text":"Người phát ngôn (Spokesperson)"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-1', 'mintzberg'],
    'seed-qth-02'
  ),

  -- QTH Chapter 2 (2 questions)
  (
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    'true_false',
    'easy',
    'approved',
    'Nguyên tắc "Thống nhất mệnh lệnh" của Henri Fayol quy định mỗi nhân viên chỉ nhận lệnh từ một cấp trên trực tiếp duy nhất.',
    '[{"key":"true","text":"Đúng"},{"key":"false","text":"Sai"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-2', 'fayol'],
    'seed-qth-03'
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    'fill_blank',
    'medium',
    'approved',
    'Thí nghiệm nổi tiếng tại nhà máy Hawthorne do Elton Mayo chủ trì đã đặt nền móng cho trường phái quản trị ________.',
    '[]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-2', 'hawthorne'],
    'seed-qth-04'
  ),

  -- QTH Chapter 3 (2 questions)
  (
    '30000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000003',
    'single_choice',
    'easy',
    'approved',
    'Yếu tố nào sau đây KHÔNG nằm trong mô hình 5 áp lực cạnh tranh của Michael Porter?',
    '[{"key":"A","text":"Quyền thương lượng của nhà cung cấp"},{"key":"B","text":"Đe dọa từ sản phẩm thay thế"},{"key":"C","text":"Tỷ lệ lạm phát của nền kinh tế"},{"key":"D","text":"Nguy cơ từ đối thủ tiềm ẩn"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-3', 'porter'],
    'seed-qth-05'
  ),
  (
    '30000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000003',
    'case_study',
    'hard',
    'approved',
    'Dựa vào tình huống trên, áp lực cạnh tranh nào đang tác động trực tiếp và mạnh nhất lên chuỗi trà sữa ABC?',
    '[{"key":"A","text":"Quyền thương lượng của nhà cung cấp bao bì"},{"key":"B","text":"Sự cạnh tranh gay gắt của đối thủ hiện tại kết hợp rào cản gia nhập thấp"},{"key":"C","text":"Chính sách thuế nhập khẩu nông sản"},{"key":"D","text":"Sự thiếu hụt lao động trình độ tiến sĩ"}]'::jsonb,
    NULL, NULL,
    'Chuỗi trà sữa ABC hoạt động tại khu vực gần các trường đại học. Trong vòng 6 tháng qua, có thêm 8 thương hiệu đồ uống mới mở cửa trên cùng tuyến phố với chi phí đầu tư mặt bằng ban đầu không lớn, liên tục tung khuyến mãi mua 1 tặng 1 khiến biên lợi nhuận của ABC giảm 20%.',
    ARRAY['QTH', 'chuong-3', 'case-study'],
    'seed-qth-06'
  ),

  -- QTH Chapter 4 (2 questions)
  (
    '30000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000004',
    'formula_based',
    'medium',
    'approved',
    'Một doanh nghiệp cân nhắc mở rộng cửa hàng mới. Nếu nhu cầu thị trường cao (xác suất 0.6), lợi nhuận kỳ vọng đạt 400 triệu đồng; nếu nhu cầu thấp (xác suất 0.4), lỗ 100 triệu đồng. Hãy tính Giá trị tiền tệ kỳ vọng EMV (đơn vị: triệu đồng).',
    '[]'::jsonb,
    NULL,
    'EMV = \sum P_i \times V_i',
    NULL,
    ARRAY['QTH', 'chuong-4', 'emv'],
    'seed-qth-07'
  ),
  (
    '30000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000004',
    'single_choice',
    'medium',
    'approved',
    'Theo mô hình hợp lý giới hạn (Bounded Rationality) của Herbert Simon, nhà quản trị thường lựa chọn phương án nào?',
    '[{"key":"A","text":"Phương án tối ưu tuyệt đối với thông tin hoàn hảo"},{"key":"B","text":"Phương án thỏa mãn (Satisficing) đủ tốt trong giới hạn thời gian và thông tin"},{"key":"C","text":"Phương án ngẫu nhiên không cần tiêu chí"},{"key":"D","text":"Phương án chi phí bằng 0"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-4', 'simon'],
    'seed-qth-08'
  ),

  -- QTH Chapter 5 (2 questions)
  (
    '30000000-0000-4000-8000-000000000009',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000005',
    'multiple_choice',
    'easy',
    'approved',
    'Trong mô hình thiết lập mục tiêu SMART, các chữ cái S và M đại diện cho những tiêu chí nào?',
    '[{"key":"A","text":"Specific (Cụ thể)"},{"key":"B","text":"Measurable (Đo lường được)"},{"key":"C","text":"Maximum (Tối đa hóa)"},{"key":"D","text":"Secret (Bảo mật)"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-5', 'smart'],
    'seed-qth-09'
  ),
  (
    '30000000-0000-4000-8000-000000000010',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000005',
    'essay',
    'medium',
    'approved',
    'Trình bày bản chất của phương pháp Quản trị theo mục tiêu (MBO) và nêu ít nhất 3 lợi ích của MBO đối với doanh nghiệp.',
    '[]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-5', 'mbo'],
    'seed-qth-10'
  ),

  -- QTH Chapter 6 (2 questions)
  (
    '30000000-0000-4000-8000-000000000011',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000006',
    'single_choice',
    'medium',
    'approved',
    'Mô hình cơ cấu tổ chức nào cho phép nhân viên thuộc một phòng ban chức năng đồng thời tham gia báo cáo cho trưởng dự án?',
    '[{"key":"A","text":"Cơ cấu trực tuyến đơn giản"},{"key":"B","text":"Cơ cấu ma trận (Matrix)"},{"key":"C","text":"Cơ cấu theo địa lý thuần túy"},{"key":"D","text":"Cơ cấu tập quyền tuyệt đối"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-6', 'matrix'],
    'seed-qth-11'
  ),
  (
    '30000000-0000-4000-8000-000000000012',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000006',
    'true_false',
    'easy',
    'approved',
    'Với cùng quy mô nhân sự, tầm hạn quản trị rộng sẽ dẫn đến cơ cấu tổ chức có ít tầng nấc trung gian (cơ cấu phẳng) hơn.',
    '[{"key":"true","text":"Đúng"},{"key":"false","text":"Sai"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-6', 'span-of-control'],
    'seed-qth-12'
  ),

  -- QTH Chapter 7 (2 questions)
  (
    '30000000-0000-4000-8000-000000000013',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000007',
    'single_choice',
    'medium',
    'approved',
    'Theo thuyết Hai nhân tố của Frederick Herzberg, yếu tố nào sau đây thuộc nhóm "Nhân tố động viên" (Motivators)?',
    '[{"key":"A","text":"Chính sách và quy định công ty"},{"key":"B","text":"Điều kiện làm việc an toàn"},{"key":"C","text":"Sự công nhận thành tích và cơ hội thăng tiến"},{"key":"D","text":"Mối quan hệ bình thường với đồng nghiệp"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-7', 'herzberg'],
    'seed-qth-13'
  ),
  (
    '30000000-0000-4000-8000-000000000014',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000007',
    'image_based',
    'easy',
    'approved',
    'Quan sát sơ đồ Tháp nhu cầu Maslow (từ đáy lên đỉnh 5 bậc): Bậc cao nhất ở đỉnh tháp (số 5) thể hiện nhu cầu nào?',
    '[{"key":"A","text":"Nhu cầu sinh lý"},{"key":"B","text":"Nhu cầu an toàn"},{"key":"C","text":"Nhu cầu xã hội"},{"key":"D","text":"Nhu cầu tự thể hiện bản thân (Self-actualization)"}]'::jsonb,
    'questions/maslow-pyramid.png', NULL, NULL,
    ARRAY['QTH', 'chuong-7', 'maslow', 'image'],
    'seed-qth-14'
  ),

  -- QTH Chapter 8 (2 questions)
  (
    '30000000-0000-4000-8000-000000000015',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000008',
    'single_choice',
    'easy',
    'approved',
    'Việc bộ phận QC kiểm tra chất lượng nguyên liệu đầu vào trước khi đưa vào dây chuyền sản xuất là hình thức kiểm soát nào?',
    '[{"key":"A","text":"Kiểm soát lường trước (Feedforward control)"},{"key":"B","text":"Kiểm soát phản hồi (Feedback control)"},{"key":"C","text":"Kiểm soát sau bán hàng"},{"key":"D","text":"Kiểm soát tài chính cuối kỳ"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-8', 'control'],
    'seed-qth-15'
  ),
  (
    '30000000-0000-4000-8000-000000000016',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000008',
    'multiple_choice',
    'medium',
    'approved',
    'Thẻ điểm cân bằng (Balanced Scorecard) của Kaplan & Norton bao gồm những khía cạnh nào?',
    '[{"key":"A","text":"Tài chính"},{"key":"B","text":"Khách hàng"},{"key":"C","text":"Quy trình nội bộ"},{"key":"D","text":"Học hỏi và phát triển"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-8', 'bsc'],
    'seed-qth-16'
  ),

  -- Core Subjects Questions (10 questions across KTVM1, KTVM2, KTL, NLKT, TCDN, MKT, XSTK, QTCL)
  (
    '30000000-0000-4000-8000-000000000017',
    '10000000-0000-4000-8000-000000000002',
    NULL,
    'formula_based',
    'medium',
    'approved',
    'Khi giá hàng hóa X tăng 10% làm lượng cầu giảm 20%, hãy tính hệ số co giãn của cầu theo giá Ed (nhập số thực, ví dụ -2).',
    '[]'::jsonb,
    NULL,
    'E_d = \frac{\%\Delta Q_d}{\%\Delta P}',
    NULL,
    ARRAY['KTVM1', 'co-gian'],
    'seed-ktvm1-01'
  ),
  (
    '30000000-0000-4000-8000-000000000018',
    '10000000-0000-4000-8000-000000000002',
    NULL,
    'single_choice',
    'easy',
    'approved',
    'Trong thị trường cạnh tranh hoàn hảo, doanh nghiệp tối đa hóa lợi nhuận tại mức sản lượng có:',
    '[{"key":"A","text":"P = MC (Giá bằng Chi phí biên)"},{"key":"B","text":"P > ATC tối thiểu"},{"key":"C","text":"MR > MC"},{"key":"D","text":"FC = VC"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['KTVM1', 'canh-tranh-hoan-hao'],
    'seed-ktvm1-02'
  ),
  (
    '30000000-0000-4000-8000-000000000019',
    '10000000-0000-4000-8000-000000000003',
    NULL,
    'formula_based',
    'medium',
    'approved',
    'Trong nền kinh tế đóng có khuynh hướng tiêu dùng biên MPC = 0.75 và không có thuế thu nhập biên, số nhân chi tiêu tự định k bằng bao nhiêu?',
    '[]'::jsonb,
    NULL,
    'k = \frac{1}{1 - MPC}',
    NULL,
    ARRAY['KTVM2', 'so-nhan'],
    'seed-ktvm2-01'
  ),
  (
    '30000000-0000-4000-8000-000000000020',
    '10000000-0000-4000-8000-000000000003',
    NULL,
    'single_choice',
    'medium',
    'approved',
    'Công cụ nào sau đây thuộc chính sách tài khóa mở rộng của Chính phủ?',
    '[{"key":"A","text":"Tăng lãi suất tái chiết khấu"},{"key":"B","text":"Tăng chi tiêu công và giảm thuế"},{"key":"C","text":"Tăng tỷ lệ dự trữ bắt buộc"},{"key":"D","text":"Bán trái phiếu chính phủ trên thị trường mở"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['KTVM2', 'tai-khoa'],
    'seed-ktvm2-02'
  ),
  (
    '30000000-0000-4000-8000-000000000021',
    '10000000-0000-4000-8000-000000000004',
    NULL,
    'single_choice',
    'medium',
    'approved',
    'Trong mô hình hồi quy tuyến tính OLS, hiện tượng các biến độc lập có mối tương quan tuyến tính chặt chẽ với nhau được gọi là:',
    '[{"key":"A","text":"Phương sai sai số thay đổi (Heteroskedasticity)"},{"key":"B","text":"Đa cộng tuyến (Multicollinearity)"},{"key":"C","text":"Tự tương quan (Autocorrelation)"},{"key":"D","text":"Phân phối chuẩn phần dư"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['KTL', 'ols'],
    'seed-ktl-01'
  ),
  (
    '30000000-0000-4000-8000-000000000022',
    '10000000-0000-4000-8000-000000000005',
    NULL,
    'fill_blank',
    'easy',
    'approved',
    'Phương trình kế toán cơ bản thể hiện cân đối giữa Tài sản và Nguồn vốn là: Tài sản = Nợ phải trả + ________.',
    '[]'::jsonb,
    NULL,
    '\text{Tài sản} = \text{Nợ phải trả} + \text{Vốn chủ sở hữu}',
    NULL,
    ARRAY['NLKT', 'phuong-trinh-ke-toan'],
    'seed-nlkt-01'
  ),
  (
    '30000000-0000-4000-8000-000000000023',
    '10000000-0000-4000-8000-000000000007',
    NULL,
    'formula_based',
    'medium',
    'approved',
    'Doanh nghiệp có Lợi nhuận sau thuế 300 tỷ đồng và Vốn chủ sở hữu bình quân 1500 tỷ đồng. Tính tỷ suất sinh lời trên vốn chủ sở hữu ROE (%) (nhập số, ví dụ 20).',
    '[]'::jsonb,
    NULL,
    'ROE = \frac{\text{Lợi nhuận sau thuế}}{\text{Vốn chủ sở hữu}} \times 100\%',
    NULL,
    ARRAY['TCDN', 'roe'],
    'seed-tcdn-01'
  ),
  (
    '30000000-0000-4000-8000-000000000024',
    '10000000-0000-4000-8000-000000000010',
    NULL,
    'multiple_choice',
    'easy',
    'approved',
    'Mô hình Marketing Mix 4P truyền thống bao gồm những yếu tố nào?',
    '[{"key":"A","text":"Product (Sản phẩm)"},{"key":"B","text":"Price (Giá cả)"},{"key":"C","text":"Place (Phân phối)"},{"key":"D","text":"Promotion (Xúc tiến)"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['MKT', '4p'],
    'seed-mkt-01'
  ),
  (
    '30000000-0000-4000-8000-000000000025',
    '10000000-0000-4000-8000-000000000015',
    NULL,
    'true_false',
    'medium',
    'approved',
    'Trong kiểm định giả thuyết thống kê, khi giá trị p-value nhỏ hơn mức ý nghĩa alpha (ví dụ p < 0.05), ta bác bỏ giả thuyết không H0.',
    '[{"key":"true","text":"Đúng"},{"key":"false","text":"Sai"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['XSTK', 'kiem-dinh'],
    'seed-xstk-01'
  ),
  (
    '30000000-0000-4000-8000-000000000026',
    '10000000-0000-4000-8000-000000000011',
    NULL,
    'case_study',
    'hard',
    'approved',
    'Trong tình huống trên, chiến lược cạnh tranh tổng quát nào theo Michael Porter mà hãng hàng không giá rẻ đang theo đuổi?',
    '[{"key":"A","text":"Chiến lược Dẫn đầu chi phí (Cost Leadership)"},{"key":"B","text":"Chiến lược Khác biệt hóa cao cấp (Differentiation)"},{"key":"C","text":"Chiến lược Đa dạng hóa đồng tâm"},{"key":"D","text":"Chiến lược Thu hẹp giải thể"}]'::jsonb,
    NULL, NULL,
    'Hãng hàng không VietBudget khai thác duy nhất một dòng máy bay thân hẹp để tối ưu chi phí bảo trì, sử dụng sân bay phụ có phí đỗ thấp, bán vé trực tuyến 100% và tách riêng phí hành lý ký gửi để đưa ra mức giá vé thấp hơn 35% so với các hãng truyền thống.',
    ARRAY['QTCL', 'porter', 'case-study'],
    'seed-qtcl-01'
  )
ON CONFLICT (id) DO NOTHING;

-- 1:1 Protected Answers & Explanations
INSERT INTO public.question_solutions (question_id, correct_answer, explanation, knowledge_points)
VALUES
  ('30000000-0000-4000-8000-000000000001', '{"value":"B"}'::jsonb, 'Theo mô hình 3 kỹ năng của Robert Katz, nhà quản trị cấp cao cần kỹ năng tư duy (nhận thức tổng thể, hoạch định chiến lược) ở mức cao nhất.', ARRAY['Kỹ năng tư duy', 'Cấp bậc quản trị']),
  ('30000000-0000-4000-8000-000000000002', '{"values":["A","C","D"]}'::jsonb, 'Nhóm vai trò Thông tin gồm Monitor (Thu thập), Disseminator (Truyền đạt) và Spokesperson (Phát ngôn). Negotiator thuộc nhóm Quyết định.', ARRAY['10 vai trò Mintzberg']),
  ('30000000-0000-4000-8000-000000000003', '{"value":true}'::jsonb, 'Đúng. Nguyên tắc thống nhất mệnh lệnh của Fayol nhằm tránh xung đột chỉ thị cho nhân viên.', ARRAY['14 nguyên tắc Fayol']),
  ('30000000-0000-4000-8000-000000000004', '{"accepted":["tâm lý xã hội","tâm lý - xã hội","hành vi","tâm lý"]}'::jsonb, 'Thí nghiệm Hawthorne chứng minh yếu tố tâm lý, sự quan tâm và nhóm xã hội ảnh hưởng mạnh tới năng suất.', ARRAY['Trường phái tâm lý - xã hội', 'Elton Mayo']),
  ('30000000-0000-4000-8000-000000000005', '{"value":"C"}'::jsonb, 'Lạm phát thuộc môi trường vĩ mô (chữ E - Economic trong PESTEL), không nằm trong 5 áp lực ngành của Porter.', ARRAY['PESTEL', '5 áp lực Porter']),
  ('30000000-0000-4000-8000-000000000006', '{"value":"B"}'::jsonb, 'Chi phí gia nhập thấp khiến 8 thương hiệu mới tham gia nhanh chóng, gia tăng cạnh tranh trực tiếp và bào mòn biên lợi nhuận.', ARRAY['5 áp lực Porter', 'Rào cản gia nhập']),
  ('30000000-0000-4000-8000-000000000007', '{"accepted":["200","200 triệu"],"numeric_value":200,"tolerance":0.01}'::jsonb, 'EMV = 0.6 * 400 + 0.4 * (-100) = 240 - 40 = 200 triệu đồng.', ARRAY['EMV', 'Ra quyết định trong rủi ro']),
  ('30000000-0000-4000-8000-000000000008', '{"value":"B"}'::jsonb, 'Herbert Simon chỉ ra rằng nhà quản trị chọn phương án thỏa mãn (satisficing) vì không thể có đủ thông tin và thời gian vô hạn.', ARRAY['Hợp lý giới hạn', 'Herbert Simon']),
  ('30000000-0000-4000-8000-000000000009', '{"values":["A","B"]}'::jsonb, 'SMART gồm Specific (Cụ thể), Measurable (Đo lường được), Achievable, Relevant, Time-bound.', ARRAY['Mục tiêu SMART']),
  ('30000000-0000-4000-8000-000000000010', '{"rubric":"Nêu được khái niệm MBO (quản trị theo mục tiêu có sự tham gia của cấp dưới) và tối thiểu 3 lợi ích (rõ mục tiêu, tăng động lực, công bằng đánh giá, phối hợp tốt).","keywords":["mục tiêu","tham gia","động lực","đánh giá"]}'::jsonb, 'MBO (Peter Drucker) giúp liên kết mục tiêu cá nhân với mục tiêu tổ chức, nâng cao cam kết và minh bạch hóa đánh giá kết quả.', ARRAY['MBO', 'Peter Drucker']),
  ('30000000-0000-4000-8000-000000000011', '{"value":"B"}'::jsonb, 'Cơ cấu ma trận kết hợp chuyên môn hóa theo chức năng với sự linh hoạt theo dự án/sản phẩm.', ARRAY['Cơ cấu ma trận']),
  ('30000000-0000-4000-8000-000000000012', '{"value":true}'::jsonb, 'Đúng. Khi mỗi quản lý giám sát nhiều nhân viên hơn, tổ chức cần ít tầng quản lý trung gian hơn.', ARRAY['Tầm hạn quản trị']),
  ('30000000-0000-4000-8000-000000000013', '{"value":"C"}'::jsonb, 'Sự công nhận, thành tựu, bản chất công việc và cơ hội thăng tiến thuộc nhóm Nhân tố động viên.', ARRAY['Thuyết hai nhân tố Herzberg']),
  ('30000000-0000-4000-8000-000000000014', '{"value":"D"}'::jsonb, 'Bậc cao nhất trong tháp nhu cầu 5 bậc của Maslow là Nhu cầu tự thể hiện bản thân (Self-actualization).', ARRAY['Tháp Maslow']),
  ('30000000-0000-4000-8000-000000000015', '{"value":"A"}'::jsonb, 'Kiểm tra đầu vào trước khi sản xuất giúp ngăn ngừa lỗi trước khi phát sinh, là kiểm soát lường trước.', ARRAY['Kiểm soát lường trước']),
  ('30000000-0000-4000-8000-000000000016', '{"values":["A","B","C","D"]}'::jsonb, 'Balanced Scorecard đánh giá toàn diện 4 khía cạnh: Tài chính, Khách hàng, Quy trình nội bộ và Học hỏi & Phát triển.', ARRAY['Balanced Scorecard']),
  ('30000000-0000-4000-8000-000000000017', '{"accepted":["-2","-2.0"],"numeric_value":-2,"tolerance":0.01}'::jsonb, 'Ed = (-20%) / (+10%) = -2.', ARRAY['Độ co giãn cầu theo giá']),
  ('30000000-0000-4000-8000-000000000018', '{"value":"A"}'::jsonb, 'Doanh nghiệp cạnh tranh hoàn hảo là người chấp nhận giá nên P = MR; tối đa hóa lợi nhuận khi MR = MC tức P = MC.', ARRAY['Cạnh tranh hoàn hảo']),
  ('30000000-0000-4000-8000-000000000019', '{"accepted":["4"],"numeric_value":4,"tolerance":0.01}'::jsonb, 'k = 1 / (1 - 0.75) = 1 / 0.25 = 4.', ARRAY['Số nhân chi tiêu']),
  ('30000000-0000-4000-8000-000000000020', '{"value":"B"}'::jsonb, 'Chính sách tài khóa mở rộng sử dụng công cụ tăng chi tiêu chính phủ (G) và/hoặc giảm thuế (T).', ARRAY['Chính sách tài khóa']),
  ('30000000-0000-4000-8000-000000000021', '{"value":"B"}'::jsonb, 'Đa cộng tuyến xảy ra khi các biến giải thích tương quan tuyến tính cao với nhau, làm sai số chuẩn lớn.', ARRAY['Đa cộng tuyến']),
  ('30000000-0000-4000-8000-000000000022', '{"accepted":["vốn chủ sở hữu","vcsh","nguồn vốn chủ sở hữu"]}'::jsonb, 'Phương trình kế toán cơ bản: Tài sản = Nợ phải trả + Vốn chủ sở hữu.', ARRAY['Phương trình kế toán']),
  ('30000000-0000-4000-8000-000000000023', '{"accepted":["20","20%"],"numeric_value":20,"tolerance":0.01}'::jsonb, 'ROE = (300 / 1500) * 100% = 20%.', ARRAY['ROE']),
  ('30000000-0000-4000-8000-000000000024', '{"values":["A","B","C","D"]}'::jsonb, '4P gồm Product, Price, Place và Promotion.', ARRAY['Marketing Mix 4P']),
  ('30000000-0000-4000-8000-000000000025', '{"value":true}'::jsonb, 'Đúng. Khi p-value < alpha, bằng chứng mẫu đủ mạnh để bác bỏ H0 ở mức ý nghĩa alpha.', ARRAY['Kiểm định giả thuyết']),
  ('30000000-0000-4000-8000-000000000026', '{"value":"A"}'::jsonb, 'Đồng bộ đội bay, tối ưu sân bay phụ và tách dịch vụ bổ sung là biểu hiện điển hình của chiến lược Dẫn đầu chi phí.', ARRAY['Chiến lược Porter'])
ON CONFLICT (question_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. 4 Configured Sample Exams for Quản trị học (TP1, TP2, TP3, Final)
-- ----------------------------------------------------------------------------
INSERT INTO public.exams (
  id, subject_id, exam_area, title, description, chapter_ids,
  question_count, duration_minutes, passing_score, difficulty,
  shuffle_questions, shuffle_options, max_attempts, answer_display_mode,
  exam_mode, auto_submit_on_timeout, is_published
)
VALUES
  (
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'tp1',
    'Kiểm tra Thành phần 1 — Nền tảng & Tư tưởng Quản trị',
    'Phạm vi do Admin cấu hình: Chương 1 và Chương 2 (cho phép chế độ luyện tập hoặc thi).',
    ARRAY[
      '20000000-0000-4000-8000-000000000001'::uuid,
      '20000000-0000-4000-8000-000000000002'::uuid
    ],
    4,
    15,
    5.00,
    'mixed',
    true,
    true,
    NULL,
    'immediate',
    'practice',
    true,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'tp2',
    'Kiểm tra Thành phần 2 — Môi trường, Quyết định & Hoạch định',
    'Phạm vi do Admin cấu hình: Chương 3, Chương 4 và Chương 5.',
    ARRAY[
      '20000000-0000-4000-8000-000000000003'::uuid,
      '20000000-0000-4000-8000-000000000004'::uuid,
      '20000000-0000-4000-8000-000000000005'::uuid
    ],
    6,
    20,
    5.00,
    'mixed',
    true,
    true,
    3,
    'after_submit',
    'exam',
    true,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'tp3',
    'Kiểm tra Thành phần 3 — Tổ chức, Lãnh đạo & Kiểm soát',
    'Phạm vi do Admin cấu hình: Chương 6, Chương 7 và Chương 8.',
    ARRAY[
      '20000000-0000-4000-8000-000000000006'::uuid,
      '20000000-0000-4000-8000-000000000007'::uuid,
      '20000000-0000-4000-8000-000000000008'::uuid
    ],
    6,
    20,
    5.00,
    'mixed',
    true,
    true,
    3,
    'after_submit',
    'exam',
    true,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'final',
    'Thi Kết thúc học phần — Quản trị học (Tổng hợp 8 chương)',
    'Đề thi tổng hợp toàn bộ 8 chương học phần Quản trị học theo cấu hình Admin.',
    ARRAY[
      '20000000-0000-4000-8000-000000000001'::uuid,
      '20000000-0000-4000-8000-000000000002'::uuid,
      '20000000-0000-4000-8000-000000000003'::uuid,
      '20000000-0000-4000-8000-000000000004'::uuid,
      '20000000-0000-4000-8000-000000000005'::uuid,
      '20000000-0000-4000-8000-000000000006'::uuid,
      '20000000-0000-4000-8000-000000000007'::uuid,
      '20000000-0000-4000-8000-000000000008'::uuid
    ],
    16,
    45,
    5.00,
    'mixed',
    true,
    true,
    2,
    'after_submit',
    'exam',
    true,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. 18 Glossary Terms
-- ----------------------------------------------------------------------------
INSERT INTO public.glossary_terms (id, subject_id, chapter_id, term, english_term, definition, formula_latex, example)
VALUES
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Hiệu suất', 'Efficiency', 'Làm việc đúng cách: tối thiểu hóa chi phí nguồn lực đầu vào để tạo ra một đơn vị đầu ra.', '\text{Efficiency} = \frac{\text{Output}}{\text{Input}}', 'Giảm 12% điện năng tiêu thụ trên mỗi sản phẩm.'),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Hiệu quả', 'Effectiveness', 'Làm đúng việc: mức độ tổ chức đạt được các mục tiêu chiến lược và kết quả kỳ vọng.', NULL, 'Đạt 105% mục tiêu doanh thu quý IV.'),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'Phân tích PESTEL', 'PESTEL Analysis', 'Khung phân tích 6 nhóm yếu tố vĩ mô: Chính trị, Kinh tế, Xã hội, Công nghệ, Môi trường, Pháp lý.', NULL, 'Đánh giá tác động của thuế carbon đến ngành dệt may.'),
  ('50000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'Hợp lý giới hạn', 'Bounded Rationality', 'Mô tả việc con người ra quyết định thỏa mãn trong phạm vi giới hạn về thông tin, thời gian và năng lực xử lý.', NULL, 'Chọn nhà cung cấp đạt ngưỡng chất lượng thay vì khảo sát toàn cầu.'),
  ('50000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 'Quản trị theo mục tiêu', 'Management by Objectives (MBO)', 'Hệ thống quản trị liên kết mục tiêu tổ chức với mục tiêu cá nhân thông qua sự thống nhất giữa cấp trên và cấp dưới.', NULL, 'Đánh giá nhân viên kinh doanh dựa trên KPI doanh số đã ký đầu kỳ.'),
  ('50000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', 'Tầm hạn quản trị', 'Span of Control', 'Số lượng nhân viên cấp dưới báo cáo trực tiếp cho một nhà quản trị.', NULL, 'Trưởng phòng bán hàng quản lý trực tiếp 8 chuyên viên.'),
  ('50000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000007', 'Nhân tố duy trì', 'Hygiene Factors', 'Các yếu tố môi trường làm việc theo Herzberg giúp phòng tránh bất mãn nhưng không tự tạo động lực bứt phá.', NULL, 'Mức lương cơ bản, chính sách nghỉ phép, điều hòa văn phòng.'),
  ('50000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000008', 'Thẻ điểm cân bằng', 'Balanced Scorecard (BSC)', 'Hệ thống đo lường hiệu suất chiến lược gồm 4 khía cạnh: Tài chính, Khách hàng, Quy trình nội bộ, Học hỏi & Phát triển.', NULL, 'Kết hợp tỷ lệ giữ chân khách hàng với biên lợi nhuận ròng.'),
  ('50000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000002', NULL, 'Chi phí cơ hội', 'Opportunity Cost', 'Giá trị của phương án tốt nhất bị bỏ qua khi đưa ra một sự lựa chọn kinh tế.', NULL, 'Chi phí cơ hội của việc đi học đại học bao gồm tiền lương bị bỏ lỡ nếu đi làm.'),
  ('50000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000002', NULL, 'Độ co giãn của cầu theo giá', 'Price Elasticity of Demand', 'Tỷ lệ phần trăm thay đổi của lượng cầu khi giá hàng hóa thay đổi 1%.', 'E_d = \frac{\%\Delta Q_d}{\%\Delta P}', 'Xăng dầu thường có cầu ít co giãn theo giá trong ngắn hạn.'),
  ('50000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000003', NULL, 'Tổng sản phẩm quốc nội', 'Gross Domestic Product (GDP)', 'Tổng giá trị thị trường của tất cả hàng hóa và dịch vụ cuối cùng được sản xuất trong phạm vi lãnh thổ quốc gia trong một thời kỳ.', 'GDP = C + I + G + NX', 'Tính GDP theo phương pháp chi tiêu.'),
  ('50000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000003', NULL, 'Chính sách tài khóa', 'Fiscal Policy', 'Việc Chính phủ điều chỉnh chi tiêu công (G) và thuế (T) nhằm ổn định kinh tế vĩ mô.', NULL, 'Giảm thuế VAT xuống 8% để kích cầu tiêu dùng.'),
  ('50000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000004', NULL, 'Phương pháp OLS', 'Ordinary Least Squares', 'Phương pháp bình phương nhỏ nhất ước lượng các tham số hồi quy sao cho tổng bình phương phần dư là nhỏ nhất.', '\min \sum_{i=1}^n e_i^2', 'Ước lượng hàm tiêu dùng Keynes từ số liệu mẫu.'),
  ('50000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000005', NULL, 'Nguyên tắc giá gốc', 'Historical Cost Principle', 'Tài sản phải được ghi nhận theo giá tại thời điểm hình thành tài sản chứ không theo giá thị trường hiện tại.', NULL, 'Ghi nhận máy móc theo hóa đơn mua cộng chi phí vận chuyển lắp đặt.'),
  ('50000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000007', NULL, 'Giá trị hiện tại thuần', 'Net Present Value (NPV)', 'Tổng giá trị hiện tại của dòng tiền thuần dự án trừ đi vốn đầu tư ban đầu.', 'NPV = \sum_{t=1}^{n} \frac{CF_t}{(1+r)^t} - CF_0', 'Chấp nhận dự án khi NPV > 0.'),
  ('50000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000007', NULL, 'Chi phí vốn bình quân gia quyền', 'Weighted Average Cost of Capital (WACC)', 'Tỷ suất sinh lời tối thiểu mà doanh nghiệp phải tạo ra để đáp ứng kỳ vọng của chủ nợ và cổ đông.', 'WACC = w_d r_d (1 - T) + w_e r_e', 'Dùng WACC làm lãi suất chiết khấu thẩm định dự án mở rộng.'),
  ('50000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000010', NULL, 'Chiến lược STP', 'Segmentation - Targeting - Positioning', 'Ba bước cốt lõi của marketing chiến lược: Phân khúc thị trường, Lựa chọn thị trường mục tiêu và Định vị.', NULL, 'VinFast định vị thương hiệu xe điện thông minh cho khách hàng đô thị.'),
  ('50000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000012', NULL, 'Lượng đặt hàng kinh tế tối ưu', 'Economic Order Quantity (EOQ)', 'Mức sản lượng đặt hàng giúp tối thiểu hóa tổng chi phí đặt hàng và chi phí lưu kho.', 'EOQ = \sqrt{\frac{2DS}{H}}', 'Tối ưu hóa tồn kho nguyên liệu cho nhà máy sản xuất.')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. 18 Public Flashcards
-- ----------------------------------------------------------------------------
INSERT INTO public.flashcards (id, subject_id, chapter_id, user_id, front_text, back_text, hint, formula_latex, is_public)
VALUES
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', NULL, '4 chức năng cơ bản của Quản trị là gì?', 'Hoạch định (Planning), Tổ chức (Organizing), Lãnh đạo (Leading), Kiểm soát (Controlling).', 'P-O-L-C', NULL, true),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', NULL, 'Phân biệt Hiệu suất và Hiệu quả trong quản trị?', 'Hiệu suất = làm đúng cách (tối ưu đầu vào/đầu ra). Hiệu quả = làm đúng việc (đạt được mục tiêu).', 'Efficiency vs Effectiveness', '\text{Hiệu suất} = \frac{\text{Output}}{\text{Input}}', true),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', NULL, '3 nhóm kỹ năng của Robert Katz gồm những gì?', 'Kỹ năng kỹ thuật, Kỹ năng nhân sự và Kỹ năng tư duy (nhận thức).', 'Kỹ năng nhân sự quan trọng ở mọi cấp', NULL, true),
  ('60000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', NULL, 'Ai là tác giả của 14 nguyên tắc quản trị hành chính?', 'Henri Fayol (trường phái Quản trị hành chính cổ điển).', 'Khác với Taylor (Quản trị khoa học)', NULL, true),
  ('60000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', NULL, 'Giả định cốt lõi của Thuyết X và Thuyết Y (McGregor)?', 'Thuyết X: nhân viên lười, né trách nhiệm, cần kiểm soát chặt. Thuyết Y: nhân viên chủ động, sáng tạo, thích tự chủ.', 'Douglas McGregor', NULL, true),
  ('60000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', NULL, '6 yếu tố trong mô hình PESTEL là gì?', 'Political (Chính trị), Economic (Kinh tế), Social (Xã hội), Technological (Công nghệ), Environmental (Môi trường), Legal (Pháp lý).', 'Môi trường vĩ mô', NULL, true),
  ('60000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', NULL, '5 áp lực cạnh tranh của Michael Porter?', 'Đối thủ hiện tại, Đối thủ tiềm ẩn, Nhà cung cấp, Khách hàng, Sản phẩm thay thế.', 'Phân tích ngành', NULL, true),
  ('60000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', NULL, 'Công thức tính Giá trị tiền tệ kỳ vọng (EMV)?', 'Tổng tích giữa xác suất và kết quả của từng trạng thái tự nhiên.', 'Ra quyết định trong điều kiện rủi ro', 'EMV = \sum_{i=1}^{n} P_i \times V_i', true),
  ('60000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', NULL, '5 chữ cái trong nguyên tắc đặt mục tiêu SMART?', 'Specific (Cụ thể), Measurable (Đo lường được), Achievable (Khả thi), Relevant (Phù hợp), Time-bound (Có thời hạn).', 'Chuẩn mục tiêu hoạch định', NULL, true),
  ('60000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', NULL, 'Ưu và nhược điểm chính của cơ cấu ma trận?', 'Ưu: Tối ưu chuyên gia, linh hoạt theo dự án. Nhược: Nhân viên chịu 2 tuyến chỉ huy dễ xung đột quyền hạn.', 'Matrix structure', NULL, true),
  ('60000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000007', NULL, 'Công thức Thuyết Kỳ vọng của Victor Vroom?', 'Động lực = Kỳ vọng (E) × Công cụ (I) × Giá trị phần thưởng (V). Nếu 1 nhân tố = 0 thì động lực = 0.', 'Expectancy Theory', 'M = E \times I \times V', true),
  ('60000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000008', NULL, '3 hình thức kiểm soát theo thời điểm là gì?', 'Kiểm soát lường trước (Feedforward), Kiểm soát đồng thời (Concurrent), Kiểm soát phản hồi (Feedback).', 'Trước - Trong - Sau', NULL, true),
  ('60000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000002', NULL, NULL, 'Khi |Ed| > 1 thì cầu có tính chất gì?', 'Cầu co giãn nhiều theo giá; khi giảm giá, tổng doanh thu (TR) tăng.', 'Kinh tế vi mô', 'E_d = \frac{\%\Delta Q_d}{\%\Delta P}', true),
  ('60000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000003', NULL, NULL, '4 thành phần của GDP theo phương pháp chi tiêu?', 'Tiêu dùng hộ gia đình (C), Đầu tư tư nhân (I), Chi tiêu chính phủ (G) và Xuất khẩu ròng (NX).', 'Kinh tế vĩ mô', 'GDP = C + I + G + (X - M)', true),
  ('60000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000005', NULL, NULL, 'Kết cấu chung của tài khoản Tài sản trong kế toán?', 'Ghi Nợ khi tăng, ghi Có khi giảm; số dư cuối kỳ nằm bên Nợ.', 'Nguyên lý kế toán', NULL, true),
  ('60000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000007', NULL, NULL, 'Quy tắc ra quyết định đầu tư theo NPV và IRR?', 'Chấp nhận dự án độc lập khi NPV > 0 hoặc IRR > WACC.', 'Tài chính doanh nghiệp', 'NPV = \sum_{t=1}^n \frac{CF_t}{(1+r)^t} - CF_0', true),
  ('60000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000010', NULL, NULL, 'Khác biệt giữa 4P và 7P trong Marketing dịch vụ?', '7P bổ sung thêm 3P: People (Con người), Process (Quy trình) và Physical Evidence (Cơ sở vật chất hữu hình).', 'Marketing dịch vụ', NULL, true),
  ('60000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000004', NULL, NULL, 'Hệ số xác định R² trong mô hình hồi quy có ý nghĩa gì?', 'Đo lường tỷ lệ phần trăm biến thiên của biến phụ thuộc Y được giải thích bởi các biến độc lập X trong mô hình.', 'Kinh tế lượng', 'R^2 = \frac{ESS}{TSS} = 1 - \frac{RSS}{TSS}', true)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. 8 Achievement Badges
-- ----------------------------------------------------------------------------
INSERT INTO public.achievement_badges (id, code, name, description, icon, criteria_type, criteria_value)
VALUES
  ('70000000-0000-4000-8000-000000000001', 'streak_3', 'Khởi động bền bỉ', 'Duy trì chuỗi học tập liên tục 3 ngày.', 'Flame', 'streak_days', 3),
  ('70000000-0000-4000-8000-000000000002', 'streak_7', 'Tuần lễ tập trung', 'Duy trì chuỗi học tập liên tục 7 ngày.', 'Award', 'streak_days', 7),
  ('70000000-0000-4000-8000-000000000003', 'streak_30', 'Kỷ luật thép', 'Duy trì chuỗi học tập liên tục 30 ngày.', 'Crown', 'streak_days', 30),
  ('70000000-0000-4000-8000-000000000004', 'first_exam', 'Bước vào trường thi', 'Hoàn thành bài kiểm tra hoặc luyện đề đầu tiên.', 'FileCheck2', 'exams_completed', 1),
  ('70000000-0000-4000-8000-000000000005', 'exam_veteran', 'Chinh chiến dày dạn', 'Hoàn thành 10 lượt làm bài thi được chấm điểm.', 'Medal', 'exams_completed', 10),
  ('70000000-0000-4000-8000-000000000006', 'high_achiever', 'Bảng vàng xuất sắc', 'Đạt điểm từ 9.00/10 trở lên trong một bài thi.', 'Trophy', 'exam_score_gte_9', 1),
  ('70000000-0000-4000-8000-000000000007', 'study_5h', 'Người học chăm chỉ', 'Tích lũy 300 phút (5 giờ) học tập tập trung.', 'Clock', 'study_minutes', 300),
  ('70000000-0000-4000-8000-000000000008', 'study_20h', 'Học giả Kinh tế', 'Tích lũy 1.200 phút (20 giờ) học tập tập trung.', 'GraduationCap', 'study_minutes', 1200)
ON CONFLICT (id) DO NOTHING;
