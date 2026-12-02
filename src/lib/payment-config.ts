/** True only when the server has a Stripe secret configured. */
export const onlineProviderReady = () => Boolean(process.env.STRIPE_SECRET_KEY);
