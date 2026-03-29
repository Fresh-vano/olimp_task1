import re


TOKEN_MAPPING = {
    "ноль": "0",
    "один": "1",
    "одна": "1",
    "два": "2",
    "две": "2",
    "три": "3",
    "четыре": "4",
    "пять": "5",
    "шесть": "6",
    "семь": "7",
    "восемь": "8",
    "девять": "9",
    "десять": "10",
    "двадцать": "20",
    "тридцать": "30",
    "сорок": "40",
    "пятьдесят": "50",
    "анна": "А",
    "борис": "Б",
    "василий": "В",
    "григорий": "Г",
    "дмитрий": "Д",
    "елена": "Е",
    "иван": "И",
    "роман": "Р",
    "павел": "П",
}


def text_to_id(text: str) -> str:
    words = re.findall(r"[а-яa-z0-9-]+", (text or "").lower())
    result_phrase = []
    buffer = []

    for word in words:
        if word in TOKEN_MAPPING:
            buffer.append(TOKEN_MAPPING[word])
        else:
            if buffer:
                result_phrase.append("".join(buffer))
                buffer = []
            result_phrase.append(word)

    if buffer:
        result_phrase.append("".join(buffer))

    return " ".join(result_phrase)
