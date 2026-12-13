// 개인정보처리방침·이용약관 — 코드가 실제로 하는 일에서 쓴 글이다.
// 외부 주소에서 무언가를 받기 시작하거나 브라우저에 새로 저장하면, 여기 목록과 글을 같은 변경에서 고친다
// (test/legal.test.mjs가 목록에 없는 주소·저장 키를 찾으면 실패한다). 법률 자문이 아니며 운영자가 승인한 글이다.
import { esc } from "./seo.js";

export const LAST_UPDATED = "2026년 12월 9일";

// 방문자 정보가 닿는 곳(origins는 코드에 나오는 주소)
export const PROVIDERS = [
  { name: "Cloudflare", origins: [], role: "사이트를 전송하고 실행(호스팅)",
    data: "접속 IP 주소, 요청한 주소와 시각, 브라우저가 보내는 정보(브라우저 종류 등)",
    keep: "운영자가 오류를 고칠 때 보는 실행 기록에 최대 3일 남았다가 자동으로 지워집니다. Cloudflare 자체 보관은 Cloudflare 개인정보처리방침을 따릅니다." },
  { name: "Google Fonts", origins: ["https://fonts.googleapis.com", "https://fonts.gstatic.com"], role: "화면 글꼴 제공",
    data: "글꼴을 받을 때 브라우저가 보내는 IP 주소와 브라우저 정보",
    keep: "월드펄스는 이 정보를 받지 않습니다. Google 개인정보처리방침을 따릅니다." },
  { name: "GitHub", origins: ["https://raw.githubusercontent.com"], role: "보도 통계 자료 저장(월드펄스 서버가 받아 옴)",
    data: "방문자 정보는 전달되지 않습니다", keep: "해당 없음" },
  // 방문 집계: Worker 변수 CF_BEACON이 있을 때만 페이지에 붙고 방침에도 나온다(seo.js beaconTag)
  { name: "Cloudflare Web Analytics", analytics: true, origins: ["https://static.cloudflareinsights.com", "https://cloudflareinsights.com"], role: "방문 통계(어느 페이지를 얼마나 봤는지)",
    data: "본 페이지 주소, 들어온 경로(이전 페이지 주소), 브라우저·운영체제·기기 종류, 접속한 나라, 페이지 로딩 시간. 쿠키나 브라우저 저장소를 쓰지 않고, 방문자를 따로 알아보지 않습니다",
    keep: "운영자는 페이지별 합계 통계만 봅니다. Cloudflare 보관은 Cloudflare 개인정보처리방침을 따릅니다." },
];

// 브라우저에 남기는 것(쿠키는 쓰지 않는다)
export const STORAGE = [
  { key: "wp-theme", where: "브라우저 로컬 저장소", what: "밝은 화면·어두운 화면 선택", keep: "직접 지우기 전까지 이 기기에만 남고 서버로 보내지 않습니다." },
  { key: "wp-fav", where: "브라우저 로컬 저장소", what: "관심 나라로 고른 나라 목록(나라 코드만)", keep: "직접 지우기 전까지 이 기기에만 남고 서버로 보내지 않습니다." },
  { key: "wp-calf", where: "브라우저 로컬 저장소", what: "투자자판 경제 일정 거르기(나라·중요만 선택)", keep: "직접 지우기 전까지 이 기기에만 남고 서버로 보내지 않습니다." },
  { key: "wp-seen", where: "브라우저 로컬 저장소", what: "지난번 볼 때 관심 나라의 순위와 평소 대비(다음에 달라진 점 표시용)", keep: "볼 때마다 새로 덮어쓰고, 이 기기에만 남으며 서버로 보내지 않습니다." },
  { key: "서비스 워커 저장소", where: "브라우저 캐시", what: "앱으로 설치했거나 인터넷이 끊겼을 때 보여 줄 화면 파일·국기·지도 그림", keep: "새 버전이 나오면 옛 저장본을 지웁니다. 개인정보는 들어 있지 않습니다." },
];

const contactHTML = (email) => (email
  ? `<a href="mailto:${esc(email)}">${esc(email)}</a>`
  : "문의 메일은 준비 중입니다. 준비되면 이 자리에 적겠습니다.");

export function privacyBody(email, { analytics = false } = {}) {
  const provs = PROVIDERS.filter((p) => analytics || !p.analytics);
  return `
<section class="card prose">
<h1>개인정보처리방침</h1>
<p class="lead">시행일 ${LAST_UPDATED}</p>
<p>월드펄스에는 회원 가입·로그인·댓글·문의 양식이 없고, 이름·이메일·전화번호 같은 개인정보를 직접 받지 않습니다. 다만 웹사이트가 열리려면 접속 정보가 사이트를 실어 나르는 업체에 전달됩니다. 그 내용을 아래에 적습니다.</p>
<h2>1. 직접 받는 개인정보</h2>
<p>없습니다.</p>
<h2>2. 접속할 때 업체에 전달되는 정보</h2>
<ul class="plain legal">${provs.map((p) => `<li><div><b>${esc(p.name)}</b> — ${esc(p.role)}<br><span>전달되는 정보: ${esc(p.data)}</span><br><span>보관: ${esc(p.keep)}</span></div></li>`).join("")}</ul>
<p>월드펄스는 이 정보로 방문자를 알아보거나 따로 모아 두지 않고, 다른 곳에 팔거나 넘기지 않습니다. 이 업체들의 서버는 미국 등 국외에 있을 수 있습니다.</p>
<h2>3. 브라우저에 저장하는 것</h2>
<p>월드펄스는 쿠키를 만들지 않습니다. 아래 네 가지만 이 기기 브라우저에 저장합니다.</p>
<ul class="plain legal">${STORAGE.map((s) => `<li><div><b>${esc(s.key)}</b> (${esc(s.where)}) — ${esc(s.what)}<br><span>${esc(s.keep)}</span></div></li>`).join("")}</ul>
<p>브라우저 설정의 사이트 데이터 삭제로 언제든 지울 수 있습니다.</p>
<h2>4. 광고와 방문 통계</h2>
<p>${analytics ? "방문 통계는 위 2번의 Cloudflare Web Analytics로, 쿠키 없이 페이지별 방문 합계만 봅니다. 광고는 쓰지 않습니다. 광고를 붙이기 전에 이 방침을 먼저 고치고 시행일을 바꿉니다." : "지금은 광고와 방문 통계 도구를 쓰지 않습니다. 붙이기 전에 이 방침을 먼저 고치고 시행일을 바꿉니다."}</p>
<h2>5. 다른 사이트 링크</h2>
<p>원문 기사·위키백과·출처 링크를 누르면 그 사이트로 이동하며, 그때부터는 그 사이트의 개인정보처리방침을 따릅니다.</p>
<h2>6. 이용자의 권리</h2>
<p>월드펄스가 직접 받는 개인정보가 없어 열람·정정·삭제를 요청할 정보가 없습니다. 브라우저에 저장된 내용은 위 방법으로 직접 지울 수 있고, 궁금한 점은 아래로 문의해 주세요.</p>
<h2>7. 개인정보 보호책임자와 문의</h2>
<p>월드펄스 운영자. ${contactHTML(email)}</p>
<h2>8. 방침이 바뀔 때</h2>
<p>내용을 바꾸면 이 페이지에 새 시행일과 함께 알립니다.</p>
</section>`;
}

export function termsBody(email) {
  return `
<section class="card prose">
<h1>이용약관</h1>
<p class="lead">시행일 ${LAST_UPDATED}</p>
<h2>1. 서비스</h2>
<p>월드펄스는 GDELT 프로젝트가 공개하는 전 세계 기사 목록으로 나라별 보도량을 세어 보여 주는 무료 웹사이트입니다. 위키백과 주요 사건을 AI로 옮긴 문장과, 기사 제목을 재료로 AI가 새로 쓴 요약을 함께 싣습니다.</p>
<h2>2. 정보의 성격</h2>
<p>숫자는 보도량 통계이고, 사건 종류는 기계 분류, 요약과 번역은 AI가 쓴 문장이라 틀리거나 빠진 내용이 있을 수 있습니다. 월드펄스의 내용은 투자 권유가 아니며, 이를 보고 내린 판단과 그 결과는 이용자에게 있습니다.</p>
<h2>3. 저작권과 출처</h2>
<p>월드펄스가 쓴 문장과 통계 화면의 권리는 운영자에게 있습니다. 위키백과에서 옮긴 문장은 원문과 같은 CC BY-SA 4.0 라이선스를 따르고, 보도량 자료는 The GDELT Project, 국기 그림은 flag-icons(MIT), 지도는 Natural Earth에서 왔습니다. 인용할 때는 월드펄스와 원래 출처를 함께 밝혀 주세요.</p>
<h2>4. 하지 말아야 할 일</h2>
<p>서버에 무리를 줄 만큼 자동으로 대량 수집하는 일, 월드펄스의 문장이나 화면을 출처 없이 그대로 옮겨 다른 서비스인 것처럼 보이게 하는 일은 하지 말아 주세요.</p>
<h2>5. 서비스 변경과 중단</h2>
<p>무료 서비스라 내용이 바뀌거나 예고 없이 멈출 수 있습니다. 자료를 주는 곳(GDELT·위키백과)이 멈추면 화면이 늦게 바뀔 수 있습니다.</p>
<h2>6. 책임의 한계</h2>
<p>운영자는 법이 허용하는 범위에서 서비스 이용이나 내용의 오류로 생긴 손해에 책임지지 않습니다. 다만 운영자의 고의나 중대한 과실로 생긴 손해는 예외입니다.</p>
<h2>7. 다른 사이트</h2>
<p>원문 기사와 출처 링크가 가리키는 사이트는 월드펄스가 운영하지 않으며, 그 사이트의 약관을 따릅니다.</p>
<h2>8. 준거법</h2>
<p>이 약관은 대한민국 법을 따릅니다.</p>
<h2>9. 약관이 바뀔 때와 문의</h2>
<p>내용을 바꾸면 이 페이지에 새 시행일과 함께 알립니다. 문의: ${contactHTML(email)}</p>
</section>`;
}
