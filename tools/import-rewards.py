"""Read verified reward milestones and task-reference ranges into rewards.json.

Run with the workbook path as an argument. The workbook is opened read-only and is
never saved. The independent generic "每日任務" block remains outside both event modes.
"""

import json
import re
import sys
import struct
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook


CURRENCY = {
    "GOLD": "gold",
    "NODE_STONE": "core",
    "DICETREE_REFUND": "treeSeed",
    "TICKET_COOP": "coopTicket",
    "TICKET_ARENA": "arenaTicket",
    "SKIN_COIN": "skinCoin",
}
REPEATABLE_CURRENCY = {**CURRENCY, "TICKET_SIXDICE": "luckyDiceTicket"}
DICE_NODES = {
    "UNIQUE:Dice_BINGO3": "4008",
    "RAW:Dice_Slow3": "5006",
    "RAW:Dice_SPEEDGUN3": "5008",
}
# Arena (game 1.2.4): the workbook predates the arena revamp, so these come from the client.
# ArenaRewardTable.Token (tokens per final streak, paid once when the streak ends; checked in game)
# replaced the gold column (RewardPer_LV1) the workbook still shows. Weekly reset: Monday 00:00 UTC+9.
ARENA_STREAK_TOKENS = {0: 1, 1: 1, 2: 1, 3: 2, 4: 3, 5: 5}
ARENA_STREAK_NOTE = "連勝中斷時依最終連勝數發放；各檔不是累加獎勵。競技場代幣每週一 00:00（UTC+9）重置。"
# ArenaMarketTable rows in table order (= in-game order): (Id, GoodsType, Amount, Price, BuyLimitWeek).
ARENA_SHOP = [
    (1, "NODE_STONE", 1, 10, 5),
    (2, "TICKET_RELIC", 1, 5, 5),
    (3, "TICKET_RELIC", 5, 25, 1),
    (4, "GOLD", 200, 1, 40),
    (5, "GOLD", 30000, 25, 10),
    (6, "DICETREE_REFUND", 1, 30, 1),
]
ARENA_SHOP_NOTE = "以競技場代幣購買，商品固定；購買次數與持有的代幣每週一 00:00（UTC+9）重置。"


def apply_arena(repeatable):
    """Overlay the 1.2.4 arena data (token streak rewards, arena shop) on the workbook import."""
    streak = next(s for s in repeatable["sections"] if s["id"] == "arena-streak")
    assert [t["requirement"] for t in streak["tiers"]] == sorted(ARENA_STREAK_TOKENS)
    for tier in streak["tiers"]:
        tier["rewards"] = [{"type": "currency", "kind": "arenaToken", "amount": ARENA_STREAK_TOKENS[tier["requirement"]]}]
    streak["note"] = ARENA_STREAK_NOTE
    kinds = {**CURRENCY, "TICKET_RELIC": "relicCrystal"}
    repeatable["shop"] = {
        "id": "arena-shop", "title": "競技場商店", "note": ARENA_SHOP_NOTE, "priceKind": "arenaToken",
        "items": [{"id": f"arena-shop-{row}", "reward": {"type": "currency", "kind": kinds[goods], "amount": amount},
                   "price": price, "weeklyLimit": limit} for row, goods, amount, price, limit in ARENA_SHOP],
    }
    return repeatable


# Collectible names are the game's own (client ProfileIconTable / ProfileFrameTable /
# ProfileBannerTable `Local_Name`, zh-tw), keyed by reward ID. The workbook's labels are
# its own shorthand ("simple 橫幅", faction avatar names) and are not used for these.
# Achievement group id = the client's ArchiveKind (AchievementsTable), so translations
# are not keyed by the Chinese name. The sheet only has the Chinese name; a group missing
# here stops the import.
ACHIEVEMENT_KINDS = {
    "召喚骰子": "DiceSpawn",
    "合成骰子": "DiceMerge",
    "強化骰子": "DiceUpgrade",
    "狩獵SP魔像": "KillMonsterHunt",
    "參加競技場": "ArenaMatch",
    "體驗戰術效果": "TacticsShow",
    "達成【一般】難度合作擊殺怪物數": "CoopKillCountHigh",
    "達成競技場3連勝": "ArenaWinStreak3",
    "達成競技場4連勝": "ArenaWinStreak4",
    "達成競技場5連勝": "ArenaWinStreak5",
    "擊殺首領": "KillMonsterBoss",
    "擊殺蛇王首領": "KillMonsterSnake",
    "擊殺騎士首領": "KillMonsterRoyal",
    "擊殺軟泥怪首領": "KillMonsterBubble",
    "擊殺極速狂影首領": "KillMonsterQuick",
    "擊殺熵魔首領": "KillMonsterRecovery",
    "擊殺掠奪者首領": "KillMonsterThief",
    "擊殺熔岩巨獸首領": "KillMonsterAssassin",
    "擊殺時空魔靈首領": "KillMonsterHacking",
    "擊殺史萊姆首領": "KillMonsterSlime",
    "擊殺小丑首領": "KillMonsterJoker",
    "於任意模式擊殺怪物": "KillMonster",
    "達成【困難】難度合作擊殺怪物數": "CoopKillCountHigh_Hard",
    "累積獲得討伐硬幣": "TacticsCoinAccum",
    "累積購買裂縫效果": "TacticsBuyAccum",
    "累積購買一般階級裂縫效果": "TacticsNormalBuyAccum",
    "累積購買稀有階級裂縫效果": "TacticsRairBuyAccum",
    "累積購買傳說階級裂縫效果": "TacticsLegendBuyAccum",
    "累積持有超越骰子": "MythicDiceCount",
    "超越骰子特性節點排位總和": "MythicNodeRankSum",
    "擊殺皇家騎士": "KillMonsterRoyal_Hard",
    "擊殺國王史萊姆": "KillMonsterSlime_Hard",
    "擊殺深層軟泥怪": "KillMonsterBubble_Hard",
    "擊殺女王蛇": "KillMonsterSnake_Hard",
    "擊殺幻影掠奪者": "KillMonsterThief_Hard",
    "擊殺瘋狂小丑": "KillMonsterJoker_Hard",
    "擊殺炙熱熔岩巨獸": "KillMonsterAssassin_Hard",
    "擊殺疾風仙子": "KillMonsterQuick_Hard",
    "擊殺雷昂": "KillMonsterLeon_Hard",
}

OFFICIAL_LABELS = {
    "RAW:Profile_Banner_simple": "新手橫幅",
    "RAW:Profile_Banner_spark": "高手橫幅",
    "RAW:Profile_Banner_green": "綠色橫幅",
    "RAW:Profile_Banner_Hard_Clear": "大師橫幅",
    "RAW:Profile_nature": "青兒",
    "RAW:Profile_engineering": "里克",
    "RAW:Profile_Magic": "艾科",
    "RAW:Profile_Invader": "伊安",
    "RAW:profile_arena": "競技場霸王",
    "RAW:rd2_ui_profile_rank_base_gold": "競技場黃金圖示",
    "RAW:rd2_ui_profile_rank_base_silver": "競技場白銀圖示",
    "RAW:rd2_ui_profile_rank_base_bronze": "競技場青銅圖示",
    "RAW:rd2_ui_profile_rank_border_gold": "黃金邊框",
    "RAW:rd2_ui_profile_rank_border_silver": "白銀邊框",
    "RAW:rd2_ui_profile_rank_border_bronze": "青銅邊框",
}
MODE_RANGES = [
    ("raid-normal", "討伐一般", "累計擊殺", "模式獎勵系統", 5, 35),
    ("raid-hard", "討伐困難", "累計擊殺", "模式獎勵系統", 39, 88),
    ("arena-pass", "競技場通行證", "累計積分", "模式獎勵系統", 92, 110),
    ("journey-7day", "7日旅程", "累計積分", "任務積分系統", 42, 46),
    ("hunt-event", "狩獵活動", "累計積分", "任務積分系統", 122, 135),
]
TASK_RANGES = {
    "journey-7day": (5, 39, 7),
    "hunt-event": (50, 119, 14),
}


def integer(value):
    if isinstance(value, str):
        value = value.replace(",", "")
    number = int(value)
    assert float(value) == number and number >= 0, value
    return number


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: import-rewards.py <master-workbook.xlsx>")
    workbook = load_workbook(sys.argv[1], read_only=True, data_only=True)
    fixed = workbook["固定獎勵統計"]
    # The workbook owns the classification. This map only joins its official
    # reward IDs to the existing website currency icon registry keys.
    fixed_currency_ids = {fixed.cell(row, 10).value for row in range(5, 11)}
    assert fixed_currency_ids == set(CURRENCY), fixed_currency_ids ^ set(CURRENCY)
    labels = {fixed.cell(row, 10).value: fixed.cell(row, 5).value
              for row in range(14, 36) if fixed.cell(row, 10).value}
    assert len(labels) == 20

    def grant(item_id, amount):
        amount = integer(amount)
        assert amount > 0
        if item_id in fixed_currency_ids:
            return {"type": "currency", "kind": CURRENCY[item_id], "amount": amount}
        if item_id in DICE_NODES:
            return {"type": "dice", "itemId": item_id, "label": labels[item_id],
                    "nodeId": DICE_NODES[item_id], "assetStatus": "ready", "amount": amount}
        if item_id == "UNIQUE:target":
            return {"type": "emote", "itemId": item_id, "label": labels[item_id],
                    "assetStatus": "ready", "icon": "/rewards/emote/target.png", "amount": amount}
        if item_id == "UNIQUE:Dice_Predator3_skin1":
            return {"type": "cosmetic", "subtype": "dice-skin", "itemId": item_id,
                    "label": "吞噬骰子－鯊魚造型", "assetStatus": "ready",
                    "icon": "/rewards/cosmetic/Dice_Predator3_skin1.png",
                    "amount": amount}
        if isinstance(item_id, str) and item_id.startswith("RAW:") and item_id in labels:
            if item_id not in OFFICIAL_LABELS:
                raise ValueError(f"No official label for {item_id}; add it to OFFICIAL_LABELS "
                                 "(client ProfileIconTable / ProfileFrameTable / ProfileBannerTable Local_Name)")
            subtype = ("banner" if item_id.startswith("RAW:Profile_Banner_") else
                       "frame" if item_id.startswith("RAW:rd2_ui_profile_rank_border_") else "avatar")
            return {"type": "cosmetic", "subtype": subtype, "itemId": item_id,
                    "label": OFFICIAL_LABELS[item_id],
                    "icon": f"/rewards/cosmetic/{item_id[4:]}.png", "assetStatus": "ready",
                    "amount": amount}
        raise ValueError(f"Unmapped reward ID: {item_id}")

    modes = []
    for mode_id, name, requirement_label, sheet_name, first, last in MODE_RANGES:
        sheet = workbook[sheet_name]
        tiers = []
        for row in range(first, last + 1):
            requirement = integer(sheet.cell(row, 1).value)
            assert sheet.cell(row, 17).value == "已確認", (sheet_name, row)
            rewards = []
            for id_col in (11, 13, 15):
                item_id = sheet.cell(row, id_col).value
                amount = sheet.cell(row, id_col + 1).value
                if item_id:
                    rewards.append(grant(item_id, amount))
                elif amount is not None:
                    # The master has no official ID for these two emotes. `emote:<name>`
                    # is the site's own key (named after the icon), not an invented game ID.
                    assert sheet_name == "模式獎勵系統" and row in (44, 78)
                    label = "STOP 表情" if row == 44 else "NO_SIGN 表情"
                    emote = "STOP" if row == 44 else "NO_SIGN"
                    rewards.append({"type": "emote", "itemId": f"emote:{emote}",
                                    "label": label, "assetStatus": "ready",
                                    "icon": f"/rewards/emote/{emote}.png", "amount": integer(amount)})
            assert rewards, (sheet_name, row)
            tiers.append({"id": f"{mode_id}-{row}", "requirement": requirement, "rewards": rewards})
        assert len(set(tier["requirement"] for tier in tiers)) == len(tiers)
        mode = {"kind": "threshold", "id": mode_id, "name": name,
                "requirementLabel": requirement_label, "tiers": tiers}
        if mode_id in TASK_RANGES:
            task_first, task_last, day_count = TASK_RANGES[mode_id]
            task_sheet = workbook["任務積分系統"]
            days = []
            for row in range(task_first, task_last + 1):
                day_text = task_sheet.cell(row, 1).value
                if day_text:
                    assert day_text == f"第{len(days) + 1}天", (row, day_text)
                    days.append({"day": len(days) + 1,
                                 "totalPoints": integer(task_sheet.cell(row, 7).value),
                                 "tasks": []})
                assert days and task_sheet.cell(row, 2).value, row
                days[-1]["tasks"].append({
                    "id": f"{mode_id}-task-{row}",
                    "name": str(task_sheet.cell(row, 2).value).strip(),
                    "requirement": integer(task_sheet.cell(row, 5).value),
                    "points": integer(task_sheet.cell(row, 6).value),
                })
            assert len(days) == day_count
            assert all(len(day["tasks"]) == 5 and
                       sum(task["points"] for task in day["tasks"]) == day["totalPoints"]
                       for day in days)
            mode["taskDays"] = days
        modes.append(mode)

    sheet = workbook["成就獎勵系統"]
    groups = {}
    current_name = None
    for row in range(4, 314):
        stage_text = sheet.cell(row, 2).value
        if not stage_text:
            continue
        assert sheet.cell(row, 11).value == "已確認", row
        if sheet.cell(row, 1).value:
            current_name = str(sheet.cell(row, 1).value).strip()
        assert current_name
        match = re.fullmatch(r"(\d+)\s*/\s*(\d+)", str(stage_text).strip())
        assert match, (row, stage_text)
        stage_number, total_stages = map(int, match.groups())
        if current_name not in ACHIEVEMENT_KINDS:
            raise ValueError(f"No ArchiveKind for achievement group {current_name!r}; add it to ACHIEVEMENT_KINDS "
                             "(client AchievementsTable)")
        group = groups.setdefault(current_name, {"id": ACHIEVEMENT_KINDS[current_name], "name": current_name, "stages": []})
        assert stage_number == len(group["stages"]) + 1, (row, current_name, stage_number)
        assert stage_number <= total_stages
        group["stages"].append({"id": f"achievement-{row}", "stage": stage_number,
                                "requirement": integer(sheet.cell(row, 3).value),
                                "rewards": [grant(sheet.cell(row, 9).value, sheet.cell(row, 10).value)]})
    assert len(groups) == 39 and sum(len(group["stages"]) for group in groups.values()) == 274
    modes.append({"kind": "achievement", "id": "achievements", "name": "成就",
                  "groups": list(groups.values())})

    counts = [sum(len(tier["rewards"]) for tier in mode["tiers"])
              if mode["kind"] == "threshold" else 274 for mode in modes]
    assert counts == [54, 135, 29, 13, 30, 274], counts
    types = Counter(reward["type"] for mode in modes for stage in
                    (mode["tiers"] if mode["kind"] == "threshold" else
                     [stage for group in mode["groups"] for stage in group["stages"]])
                    for reward in stage["rewards"])
    assert types == {"currency": 513, "dice": 3, "cosmetic": 16, "emote": 3}, types
    # Read each repeatable milestone's own source row; never derive from totals.
    def reference_section(sheet_name, first, last, requirement_col, section_id, title, metric):
        sheet = workbook[sheet_name]
        tiers = []
        for row in range(first, last + 1):
            rewards = []
            for id_col in (11, 13, 15):
                item_id = sheet.cell(row, id_col).value
                if item_id:
                    if item_id in REPEATABLE_CURRENCY:
                        reward = {"type": "currency", "kind": REPEATABLE_CURRENCY[item_id],
                                  "amount": integer(sheet.cell(row, id_col + 1).value)}
                    else:
                        reward = grant(item_id, sheet.cell(row, id_col + 1).value)
                    assert reward["amount"] > 0
                    rewards.append(reward)
            assert rewards, (sheet_name, row)
            tiers.append({"id": f"{section_id}-{row}",
                          "requirement": integer(sheet.cell(row, requirement_col).value), "rewards": rewards})
        return {"id": section_id, "title": title, "metricLabel": metric, "tiers": tiers}

    streak = reference_section("模式獎勵系統", 114, 119, 2, "arena-streak", "競技場連勝", "連勝場數")
    streak["note"] = "連勝中斷時依最終連勝數發放；各檔不是累加獎勵。"
    # User-confirmed mapping: N wins -> complete official N_pig.png.
    streak["tierImages"] = {}
    for tier in streak["tiers"]:
        wins = tier["requirement"]
        file = f"{wins}_pig.png"
        pig = Path(__file__).resolve().parents[1] / "public/rewards/reference" / file
        width, height = struct.unpack(">II", pig.read_bytes()[16:24])
        streak["tierImages"][str(wins)] = {"src": f"/rewards/reference/{file}", "alt": f"{wins} 連勝撲滿", "width": width, "height": height}
    assert {workbook["模式獎勵系統"].cell(row, 10).value for row in range(114, 120)} == {"連勝中斷時依最終連勝數發放"}
    task_sheet = workbook["任務積分系統"]
    daily_tasks = [{"id": f"daily-task-{row}", "name": str(task_sheet.cell(row, 1).value).strip(),
                    "requirement": integer(task_sheet.cell(row, 5).value),
                    "points": integer(task_sheet.cell(row, 6).value)} for row in range(139, 147)]
    total_points = integer(task_sheet.cell(139, 7).value)
    assert sum(task["points"] for task in daily_tasks) == total_points
    daily_rewards = reference_section("任務積分系統", 149, 153, 1, "daily-points", "每日累積獎勵", "累積點數")
    # Preserve the workbook's unresolved annotation instead of claiming it was confirmed.
    assert {task_sheet.cell(row, 17).value for row in range(149, 154)} == {"獎勵圖示待辨識"}
    daily_rewards["note"] = "主表此區仍註記「獎勵圖示待辨識」；內容依已填寫的資源 ID 與數量呈現。"
    daily_rewards["title"] = "獎勵"
    repeatable = {"id": "repeatable", "name": "重複性獎勵", "sections": [streak],
                  "dailyTasks": {"tasks": daily_tasks, "totalPoints": total_points, "rewards": daily_rewards}}
    apply_arena(repeatable)
    result = {"status": "official", "note": "資料取自主表已確認的獎勵里程碑；缺圖收藏品以文字顯示。",
              "modes": modes, "repeatable": repeatable}
    workbook.close()
    output = Path(__file__).resolve().parent.parent / "data" / "rewards.json"
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{output}: {counts}; {dict(types)}")


if __name__ == "__main__":
    main()
