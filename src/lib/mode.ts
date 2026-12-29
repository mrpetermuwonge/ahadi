/**
 * How Ahadi talks to people's phones.
 *
 *  - manual (default): there is no paid WhatsApp or SMS service. Organizers, committee and staff log in by email or
 *    Google; pledgers use a private link; every WhatsApp message is a task a person sends by hand (To-do list).
 *    A phone number someone typed is never treated as proven.
 *  - automatic: set PHONE_MESSAGES=automatic once WhatsApp or SMS is connected. Codes go to phones again and
 *    messages send themselves.
 */
export const manualMode = () => process.env.PHONE_MESSAGES !== 'automatic';
