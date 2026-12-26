# Eval results

Run on 2026-12-26T00:48:15.538Z against http://localhost:3000.

| Metric | Value |
|---|---|
| Intents completed | 27 of 27 |
| Task success | 18/27 (67%) |
| Intents with a constraint violation | 0 |
| Average tool calls | 1.7 |
| Average latency | 4.4 s |
| Tokens (input / output) | 182582 / 21578 |
| Estimated cost | not priced (free tier) |

## Failures

- #2 "get me a light jain lunch": There are no open restaurants with a “light” Jain lunch within your budget. Would you like me to search without the “light” keyword or increase the price limit?
- #5 "order 10 paneer biryanis for the office": I couldn't find any open restaurants with a veg biryani right now. Would you like to try a different dish?
- #13 "a dessert under 150": There are no open restaurants offering a vegetarian dessert within Rs 150 right now. If you’d like, you can increase the price limit or try a different kind of 
- #15 "chicken biryani for two": There are no open restaurants with biryani that fit the current filters. You could try increasing the maximum price, extending the ETA limit, or removing the ra
- #20 "a dessert under 150": I’m sorry, but there are no dessert options that meet all your constraints (veg, no tree nuts, under ₹150). Could you relax the price limit or try a different t
- #21 "a vegetarian dinner without dairy under 350": I could not finish that. Please try saying it more simply.
- #16 "jain food, gluten free": I couldn’t find any open restaurants in Hyderabad that meet all those criteria.   Would you like to relax the budget or the rating requirement?
- #23 "jain food, gluten free": I’m sorry, but there are no open restaurants in Pune that meet all of your criteria (Jain, gluten‑free, within ₹500). Could you relax the budget or try a differ
- #27 "a dessert under 150": I couldn’t find any vegetarian dessert under ₹150 in Delhi. Would you like to raise the budget or try a different type of dish?

Notes: tests 1-15 ran on openai/gpt-oss-120b, the rest on openai/gpt-oss-20b (free-tier limits). Tests 16, 23, 26 and 27 ran around 6 AM when restaurants were closed.
