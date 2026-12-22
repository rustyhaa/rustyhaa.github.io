"""고객 리뷰에서 공급망(SCM) 실패를 찾는 규칙.

블랙박스 모델 대신 사람이 읽고 고칠 수 있는 정규식만 쓴다.
리뷰 제목 + 본문을 소문자로 합친 글에 적용한다.

- PATTERNS: 분류마다 '이 말이 있으면 후보'인 표현.
- NEGATABLE: 앞에 부정어(no, not, never, wasn't ...)가 바로 붙으면 버리는 분류.
  예) "no leaks", "not stale", "wasn't damaged"는 오히려 칭찬이다.
- EXCLUDE: 분류마다 '이 말이 있으면 다른 뜻'인 표현(오탐 줄이기).
"""
import re

PATTERNS = {
    # 1) 품절·구하기 어려움 (판매처가 어디든)
    "out_of_stock": [
        r"out of stock", r"\bsold out\b", r"back[- ]?order(?:ed)?", r"\bunavailable\b",
        r"no longer (?:available|carr(?:y|ies|ied)|sold|sell)", r"(?:can'?t|cannot|couldn'?t|unable to) (?:find|get) (?:it|them|this|these)\b",
        r"hard to find", r"(?:stores?|shelves) (?:near me |around here |in my area )?(?:stopped|don'?t|doesn'?t|no longer) (?:carry|carrying|stock|sell|have)",
        r"discontinued",
    ],

    # 2) 배송 지연·분실
    "late_lost_delivery": [
        r"never (?:arrived|came|showed up|was delivered|were delivered|got delivered)\b(?=\s*(?:[.!,;)]|$|at all|yet|on time|in time|until|till|for|by|and (?:i|we|the|was|they)|so |but|-))",
        r"never (?:received|got|recieved) (?:my (?:order|package|box|item|second|other|free|last)|the (?:order|package|box|item|product|shipment|second|other|rest|replacement)|this (?:order|item|product|package)|any of)",
        r"(?:arrived|came|delivered|shipped) (?:\w+ )?(?:late|days late|weeks late)", r"late deliver",
        r"took (?:over |almost |nearly |about )?(?:two|three|four|five|six|2|3|4|5|6|\d\d) (?:weeks|wks) (?:to (?:arrive|get here|get to me|ship|come|be delivered|deliver|receive)|for (?:delivery|shipping|it to (?:arrive|come|ship)))",
        r"(?:lost|stolen) (?:in (?:the )?(?:mail|transit|shipping)|package)", r"package (?:was )?lost",
        r"still (?:have not|haven'?t|not|hasn'?t|has not) (?:received|gotten|arrived|come)\b(?! around| (?:my |a |the |any )?(?:refund|reply|response|credit|answer))", r"still waiting (?:for|on) (?:my|the|this) (?:order|package|delivery|shipment|item|product|box)",
        r"shipping (?:was |took )?(?:delayed|forever|so slow|very slow|slow)",
        r"(?:delivery|shipment|shipping|package|order) (?:was |were |got |kept getting |keeps getting )?delayed", r"delayed (?:delivery|shipping|shipment|package|order)",
        r"(?:didn'?t|did not|never) (?:arrive|arrived|get delivered)\b(?=\s*(?:[.!,;)]|$|at all|yet|on time|in time|until|till|for|by|and (?:i|we|the|was|they)|so |but|-))",
    ],
    # 3) 유통기한 임박·지남
    "expired_shortdate": [
        r"\bexpired\b", r"expir(?:es|ing|ation date) (?:in|within|on|is|was) (?:\w+ ){0,3}(?:days?|weeks?|soon|next week|already)\b(?! (?:out|from now|away|later|in the future|after))",
        r"past (?:the |its |their )?(?:expiration|best[- ]by|sell[- ]by|use[- ]by|best before)",
        r"out of date", r"short[- ]dated", r"close to (?:the |its )?(?:expiration|expiry|best[- ]by|date)",
        r"(?:best[- ]by|sell[- ]by|expiration|expiry) date (?:was|is) (?:already |only |just )?(?:passed|past|gone|over|last|yesterday|\w+ (?:days?|weeks?) (?:ago|away))",
    ],
    # 4) 파손·누수·찌그러짐
    "damaged_leaking": [
        r"\bdamaged\b", r"\bcrushed\b", r"\bsmashed\b", r"\bdented\b", r"\bbusted\b",
        r"\bleak(?:ed|ing|s|y)?\b", r"broken (?:jar|bottle|glass|seal|box|package|packaging|cans?|bag|lid)",
        r"(?:jar|bottle|glass|box|package|bag|lid|seal|cans?) (?:was |were |is |are |came |arrived )?(?:broken|shattered|cracked|torn|ripped|open(?:ed)?)",
        r"\bshattered\b", r"(?:arrived|came|showed up) (?:all )?(?:broken|open(?:ed)?|torn|ripped|in pieces|crumbled|crushed|smashed)",
        r"poorly packaged", r"bad packaging", r"packaging was (?:terrible|horrible|awful|poor)",
    ],
    # 5) 녹음·온도 (콜드체인)
    "melted_heat": [
        r"\b(?:arrived|came|delivered|received|showed up|were|was|are|is|got|been|had|all|half|some|many|most)\s+(?:\w+\s+){0,3}melted",
        r"melted (?:in|during) (?:the )?(?:shipping|shipment|transit|mail|box|package|heat|truck|delivery)",
        r"melted (?:mess|and stuck|together|into each other|blob|chunk)", r"arrived (?:warm|hot)",
        r"(?:ice packs?|dry ice|cold packs?|gel packs?) (?:were |was |had )?(?:completely |all |already )?(?:melted|warm|gone)", r"(?:arrived|came) (?:\w+ )?thawed",
    ],
    # 6) 오배송·대체·수량 부족
    "wrong_item": [
        r"wrong (?:item|product|flavor|flavour|size|one|thing|kind|type|variety|order|box|package)",
        r"not what i (?:ordered|bought|paid for)", r"(?:sent|shipped|received|got) (?:me )?(?:the |a )?wrong",
        r"(?:they|amazon|shopper|seller|store|whole foods|instacart) (?:\w+ )?substituted", r"(?:sent|got|received|gave me) (?:a |the )?substitut", r"different (?:flavor|product|item|size|brand) than (?:i )?(?:ordered|pictured|advertised|shown)",
        r"(?:only|just) (?:received|got|recieved) (?:one|two|three|four|1|2|3|4|half)(?: of| out of| (?:\w+ )?(?:bags?|box(?:es)?|bottles?|packs?|packages?|jars?|cans?|containers?|items?|tins?|cases?|pouches?|instead|not)\b| *[,.!]|$)", r"missing (?:from|in) (?:the )?(?:box|package|order|shipment)",
    ],
    # 7) 신선도 문제 (눅눅함·산패·곰팡이)
    "stale_spoiled": [
        r"\bstale\b", r"\brancid\b", r"(?:was|were|are|is|had|came|arrived|found|some|ones|got|been|all|half)\s+(?:\w+\s+){0,2}mou?ldy", r"mou?ld (?:on|in|growing|all over|inside)", r"(?:covered|full) (?:in|with|of) mou?ld", r"not fresh", r"wasn'?t fresh", r"weren'?t fresh",
        r"\bspoiled\b", r"\bgone bad\b", r"went bad", r"tasted? old", r"old (?:product|stock|batch|inventory)", r"bugs? in", r"\bweevils?\b", r"infested",
    ],
}

# 앞에 부정어가 붙으면 버리는 분류
NEGATABLE = {"damaged_leaking", "stale_spoiled", "melted_heat", "expired_shortdate", "wrong_item"}
NEG = re.compile(r"(?:\bno\b|\bnot\b|\bnever\b|n['’]?t\b|\bwithout\b|\bnothing\b|\bzero\b|\bnone\b|\bnor\b|\bfree of\b|\bwon'?t\b)(?:\s+[\w,]+){0,3}(?:\s+or(?:\s+even)?)?\s*$")

# 분류마다 '다른 뜻'이 되는 표현
EXCLUDE = {
    # "out of stock in stores so I buy here", 'discontinued'는 그대로 두되, 상품 설명 속 'unavailable' 같은 건 드묾
    "damaged_leaking": [r"leak[- ]?proof", r"can open(?:er|ing)", r"can (?:is |be )?opened", r"you can open", r"(?:box|bag|package|tin) (?:is|are) open (?:to|at|on)", r"freshly crushed", r"instead of being crushed", r"if (?:\w+ ){0,2}(?:come|arrive|are) (?:\w+ )?(?:dented|damaged|crushed)", r"(?:left|leave|keep) the (?:bag|box|jar) open", r"don'?t know if (?:\w+ ){0,4}damaged", r"(?:will|would|might|may|could) (?:\w+ )?(?:leak|be crushed|be damaged|arrive damaged)", r"crushed (?:red|pepper|garlic|tomato|ice|nuts?|pineapple|chips|bbq|graham|oreo|cookies? (?:on|over|for|as|into)|walnuts|almonds|peanuts|pecans|pistachios|crackers? (?:on|over|for|as)|cereal (?:on|over)|up and|it|them)", r"(?:add|added|adding|sprinkle|sprinkled|topped with|top with|mixed with) (?:some |a little |with )?crushed",
                        r"(?:reduce|reduces|prevent|prevents|avoid|avoids) (?:\w+ )?(?:and )?leaks?", r"what to expect", r"no (?:leaks?|leaking)", r"brain damaged", r"damaged (?:hair|skin|teeth|liver|gut|nerves?)"],
    "melted_heat": [r"melted? (?:butter|chocolate|cheese) (?:on|over|into|and)", r"(?:melt|melted) in (?:your|my|the) mouth", r"melted? it", r"(?:needs? to|has to|should) be (?:\w+ )?melted", r"(?:reviewers?|others|people) (?:\w+ ){0,4}melted", r"(?:wasn'?t|weren'?t|not|never|no) (?:\w+ ){0,3}melted", r"cheese (?:is |was |gets |got )?(?:all |completely |fully )?melted", r"would (?:\w+ )?(?:be|arrive) (?:a |all )?melted", r"thought (?:they|it) (?:would|might) be melted", r"(?:may|might|could) be (?:\w+ )?melted", r"melted butter", r"arrived with (?:thawed|melted) (?:out )?ice"],
    "stale_spoiled": [r"(?:get|go|goes|going|gets|getting|got|become|becomes|turn|turns|turned|before|from) (?:\w+ )?(?:stale|rancid)", r"stale (?:fast|quickly|quick|after (?:opening|a few days|a day|a week))", r"(?:keep|keeps|keeping|prevent|prevents) (?:it |them |things )?(?:from (?:going |getting )?)?(?:stale|fresh)",
                      r"spoiled (?:my|our|the) (?:dog|cat|kids?|children|appetite|dinner)", r"(?:been|be|get|got|am|are|is) spoiled (?:by|with|for)", r"if (?:you|i|we) (?:get|got|receive) (?:\w+ )?(?:or )?(?:stale|rancid|moldy)", r"(?:seconds|old) or stale", r"\bspoiled rotten\b", r"(?:i'?m|we'?re|i am|we are|so|are) spoiled"],
    "wrong_item": [r"wrong (?:with|about|flavor profile)", r"wrong review", r"(?:i|we) (?:\w+ )?(?:ordered|bought|chose|picked|purchased|clicked|selected) (?:the |a )?wrong", r"bought wrong", r"thinking of the wrong", r"(?:just|recently) got one of", r"(?:review|reviewing) (?:is )?for (?:the |a )?wrong", r"oops!? wrong product", r"order for the wrong", r"(?:matter of|perhaps|maybe|if they) (?:being )?sent (?:me )?(?:the )?wrong", r"buying (?:the |a )?wrong", r"wrong (?:size|kind|type) (?:for|to fit|of (?:pods?|cups?|filters?))", r"(?:other |some )?(?:reviewers?|reviews|others|people) (?:\w+ ){0,3}(?:only (?:received|got)|got the wrong|received the wrong)", r"bought (?:the |a )?wrong", r"(?:in case|if) (?:you|i|we) (?:get|got|receive) (?:the |a )?wrong", r"not what i bought (?:it|them|this) for", r"eating the wrong", r"(?:only got|only received) (?:\w+ ){1,3}(?:once|in a blue moon|a year|a month)", r"can'?t go wrong", r"(?:sugar|salt|egg|milk|butter|flour|meal) substitut", r"substitut\w* (?:for|in) (?:sugar|salt|eggs?|milk|butter|flour|rice|pasta|bread|coffee|meat)", r"as a substitut",
                   r"(?:great|good|perfect|healthy|healthier|nice|excellent|wonderful|decent|fine|tasty|delicious|low[- ]carb|keto) substitut"],
    "expired_shortdate": [r"(?:long|good|great|far|plenty of time (?:before|until)) (?:the )?expir", r"(?:months|years|weeks) (?:away )?from (?:being )?expired", r"if (?:it'?s |it is |they'?re |they are )?expired", r"like (?:they|it) (?:are|is|were|was) expired", r"maybe (?:it['’]?s |it is |they had an |they got an )?expired", r"expired coupon", r"thought (?:it|they) (?:was|were) expired", r"as if (?:\w+ ){0,3}(?:past|expired)", r"(?:overstock|rejects?), expired", r"(?:asked|wonder(?:ed)?|ask) (?:me )?if (?:\w+ ){0,3}expired", r"(?:reviewers?|others|people|someone) (?:\w+ ){0,3}expired", r"(?:buying|buy|bought) (?:nearly|almost)[- ]expired", r"either (?:you|they) (?:sold|sent) expired", r"(?:not sure|unsure|don'?t know) if (?:\w+ ){0,5}expired", r"i think (?:it|they) (?:was|were) expired", r"date (?:was|is) over (?:a|one|two|\d)", r"(?:reduced|discounted|lower) price,? because (?:\w+ ){0,3}(?:close to|near) expir", r"stick around past"],
    "late_lost_delivery": [r"\bdelayed (?:gratification|reaction|effect|release)", r"later (?:that|the same|in the) day", r"later (?:that|the same) (?:afternoon|evening|night)", r"(?:flavor|taste|tartness|sweetness|kick|heat|spice|sourness|crunch)\w* (?:that |which )?never (?:arrived|came)", r"(?:not|n'?t) (?:giving|give) (?:\w+ ){0,5}late deliver", r"came (?:home|down|back|in) (?:\w+ )?late", r"(?:arrived|shipped|came) (?:late|early|mid)[- ](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)", r"as late as", r"lost in the shipping process"],
    "out_of_stock": [r"hard to find (?:a |an |any |good |great |quality |healthy |something |anything |one that |products? (?:that|with|without)|snacks? (?:that|with|without)|[\w-]+ (?:that|with|without) )",
                     r"(?:which|that) (?:is|are) (?:so |very |really )?hard to find", r"can'?t (?:get|find) (?:it|them|this|these) (?:quite )?(?:right|to )", r"discontinued (?:because|using|use|it|them|my)", r"hard to find (?:unsalted|vegan|gluten[- ]free|sugar[- ]free|dairy[- ]free|organic|keto|low[- ]\w+)\b",
                     r"(?:wouldn'?t|won'?t|couldn'?t) (?:find|get) (?:it|this|them) (?:cheaper|any cheaper|for less)"],
}

COMPILED = {k: [re.compile(p) for p in v] for k, v in PATTERNS.items()}
EXCL = {k: [re.compile(p) for p in v] for k, v in EXCLUDE.items()}


def match(text):
    """글 하나에 대해 {분류: 처음 걸린 위치(start, end)}를 돌려준다."""
    out = {}
    for cat, pats in COMPILED.items():
        if any(e.search(text) for e in EXCL.get(cat, [])):
            # 제외 표현이 있으면, 제외 표현과 겹치지 않는 다른 매치만 인정
            excl_spans = [m.span() for e in EXCL[cat] for m in e.finditer(text)]
        else:
            excl_spans = []
        for p in pats:
            for m in p.finditer(text):
                s, e = m.span()
                if any(a <= s < b or a < e <= b for a, b in excl_spans):
                    continue
                if cat in NEGATABLE and NEG.search(text[max(0, s - 30):s]):
                    continue
                out[cat] = (s, e)
                break
            if cat in out:
                break
    return out
