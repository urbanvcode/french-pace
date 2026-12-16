// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../src/lib/db";
import { balanceDailyFrenchAnswers, dailyFrenchSchema, remapDailyFrenchAnswers } from "../src/lib/daily-french";

async function main() {
  const conversations = await db.dailyConversation.findMany({ include: { attempts: true } });
  let attemptsUpdated = 0;
  for (const conversation of conversations) {
    const parsed = dailyFrenchSchema.parse(JSON.parse(conversation.conversationJson));
    const { content, indexMaps } = balanceDailyFrenchAnswers(parsed, conversation.id);
    await db.$transaction(async transaction => {
      await transaction.dailyConversation.update({ where: { id: conversation.id }, data: { conversationJson: JSON.stringify(content) } });
      for (const attempt of conversation.attempts) {
        const answers = JSON.parse(attempt.answersJson) as Record<string, number>;
        await transaction.dailyConversationAttempt.update({
          where: { id: attempt.id },
          data: { answersJson: JSON.stringify(remapDailyFrenchAnswers(answers, indexMaps)) },
        });
        attemptsUpdated++;
      }
    });
  }
  process.stdout.write(`Rebalanced ${conversations.length} conversations and preserved ${attemptsUpdated} attempts.\n`);
}

main().finally(() => db.$disconnect());
