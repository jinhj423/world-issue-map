// 모든 나라 목록의 지역 필터. 한국 언론이 흔히 묶는 방식으로 나눴다(이집트·튀르키예는 중동, 캅카스 3국·키프로스는 유럽).
export const REGIONS = [
  ["asia", "아시아"], ["mideast", "중동"], ["europe", "유럽"], ["africa", "아프리카"], ["americas", "아메리카"], ["oceania", "오세아니아"],
];
const LIST = {
  asia: "AF BD BN BT CN HK ID IN JP KG KH KP KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TL TM TW UZ VN",
  mideast: "AE BH EG IL IQ IR JO KW LB OM PS QA SA SY TR YE",
  europe: "AL AM AT AZ BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GE GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK UA VA XK",
  africa: "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EH ER ET GA GH GM GN GQ GW KE LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS SZ TD TF TG TN TZ UG ZA ZM ZW",
  americas: "AR BB BO BR BS BZ CA CL CO CR CU DO EC FK GL GT GY HN HT JM MX NI PA PE PR PY SR SV TT US UY VE",
  oceania: "AU FJ NC NZ PG SB VU WS",
};
export const REGION_OF = Object.fromEntries(Object.entries(LIST).flatMap(([k, s]) => s.split(" ").map((iso) => [iso, k])));
