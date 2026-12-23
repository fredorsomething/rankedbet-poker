import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { SITE } from "@/lib/site";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Terms", "Terms for playing on rankedbet.com.");

const Mail = () => <a href={`mailto:${SITE.email}`}>{SITE.email}</a>;

export default function TermsPage() {
  // with no registered entity configured, the site name stands in, so don't repeat it
  const named = SITE.operator !== SITE.name;
  return (
    <LegalPage title="Terms & Conditions" updated={SITE.termsUpdated}>
      <p>
        {SITE.domain} (the <strong>&ldquo;Site&rdquo;</strong>){" "}
        {named ? (
          <>
            is owned and operated by {SITE.operator}
            {SITE.address ? `, ${SITE.address}` : ""}
          </>
        ) : (
          <>is run by its operator{SITE.address ? `, ${SITE.address},` : ""}</>
        )}{" "}
        (<strong>&ldquo;rankedbet.com,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo;</strong> or <strong>&ldquo;our&rdquo;</strong>). These Terms and Conditions
        (the <strong>&ldquo;Terms&rdquo;</strong>) govern your access to and use of the Site and every game, feature and service we make available through it
        (together, the <strong>&ldquo;Services&rdquo;</strong>). &ldquo;You&rdquo; and &ldquo;user&rdquo; mean any person who accesses or uses the Services.
      </p>
      <p>
        By creating an account, connecting a wallet, or otherwise using the Services, you agree to be bound by these Terms and by our{" "}
        <Link href="/privacy">Privacy Policy</Link>, which is incorporated here by reference. If you do not agree, do not use the Services.
      </p>
      <div className="callout caps">
        Please read section 22 carefully. Except where prohibited by law, it requires you to resolve disputes with us through individual binding arbitration and
        waives your right to a jury trial and to take part in a class action.
      </div>

      <h2>1. About the Services</h2>
      <p>
        rankedbet.com is a peer-to-peer poker room. Players play No-Limit Texas Hold&apos;em and Pot-Limit Omaha against each other using USDC on the Solana
        blockchain, or using free chips with no cash value. We take <strong>no rake</strong> from pots and never play against you for USDC. Blackjack and Cases
        are played against the house with free chips only. Free chips can&apos;t be bought, sold, withdrawn or exchanged for anything of value.
      </p>
      <p>
        Your balance is held in a self-custodial embedded wallet that belongs to you (see section 5). USDC only leaves your wallet when you sit down at a table,
        withdraw, or switch on optional features such as Earn.
      </p>

      <h2>2. Changes to these Terms</h2>
      <p>
        We may update these Terms at any time. We will change the &ldquo;Last updated&rdquo; date above and, for material changes, show a notice on the Site.
        Changes take effect when posted. If you keep using the Services afterwards, you accept the changes. If you do not agree, stop using the Services and
        withdraw your funds.
      </p>

      <h2>3. Eligibility and where you may play</h2>
      <ul>
        <li>
          You must be at least <strong>18 years old</strong>, or the age of majority where you live if that is higher. Nobody under that age may use the
          Services, even with a parent&apos;s or guardian&apos;s consent.
        </li>
        <li>
          Online poker and real-money gaming are restricted or prohibited in some countries, states and territories. You are solely responsible for knowing and
          following the laws that apply to you. <strong>Do not use the Services where doing so is illegal.</strong> The Services are not an offer or
          solicitation in any jurisdiction where they are not permitted.
        </li>
        <li>
          We may restrict or block access from any location at our sole discretion. You must not use a VPN, proxy or any other method to get around a location
          restriction.
        </li>
        <li>
          You must not be on any sanctions list, or act on behalf of anyone who is, and must not use funds that come from or are intended for any unlawful
          activity.
        </li>
        <li>
          We do not routinely verify identity. We may still ask for information or take other steps where we reasonably believe the law, fraud prevention or the
          protection of other players requires it.
        </li>
      </ul>

      <h2>4. Your account</h2>
      <ul>
        <li>
          Accounts are created through our authentication provider, Privy, using email, a social login or an external wallet. You are responsible for keeping
          your login methods secure and for all activity on your account.
        </li>
        <li>
          <strong>One account per person.</strong> If we find that you control more than one account, we may close them and take the steps described in section
          11.
        </li>
        <li>Accounts are personal and may not be sold, transferred, shared or used on behalf of anyone else.</li>
        <li>
          Your username is permanent once chosen and must not impersonate anyone or be offensive. We may change or remove usernames that break these Terms.
        </li>
        <li>
          If you think someone else has access to your account, contact us right away at <Mail />.
        </li>
      </ul>

      <h2>5. Your wallet and your funds</h2>
      <ul>
        <li>
          When you sign up, Privy creates a <strong>self-custodial embedded Solana wallet</strong> for you. The USDC in it is yours. We cannot spend it, freeze
          it or move it without a transaction that you sign. You can export your private key at any time from the Wallet page.
        </li>
        <li>
          <strong>You alone are responsible for your private key and login methods.</strong> If you lose access to them, or someone else gains access, we may be
          unable to help and are not responsible for any resulting loss.
        </li>
        <li>
          Balances are shown in US dollars for convenience but are held as USDC, a stablecoin issued by Circle. We do not control USDC and are not responsible
          for its value, redemption or availability, or for the Solana network.
        </li>
        <li>
          Blockchain transactions are public, permanent and cannot be reversed. Funds sent to a wrong address, or on an unsupported network or token, are likely
          lost for good.
        </li>
        <li>We pay the Solana network fees for buy-ins, cash-outs, withdrawals and Earn moves. We may change this at any time.</li>
      </ul>

      <h2>6. Deposits and withdrawals</h2>
      <ul>
        <li>
          <strong>Deposits.</strong> You can send USDC on Solana straight to your wallet address, or use our deposit partner, Glide, to pay by card or with
          other crypto assets on other networks. Glide converts the payment and delivers USDC to your wallet. Third-party deposits are governed by that
          provider&apos;s own terms, fees, limits and checks, which we do not control. Any claim about a third-party payment must be raised with that provider.
          You may only use payment methods and wallets that you own.
        </li>
        <li>
          <strong>Withdrawals.</strong> You can send USDC from your wallet to any Solana address. Withdrawals made through the Site have a minimum of $1 and may
          be limited in number per day to protect players and the Site. You can also move funds at any time with your exported private key.
        </li>
        <li>
          <strong>No refunds</strong> of completed blockchain transactions are possible. Please double-check addresses and amounts.
        </li>
      </ul>

      <h2>7. Playing at the tables</h2>
      <ul>
        <li>
          <strong>Buy-in.</strong> When you sit down, the USDC for your buy-in moves from your wallet into the table escrow wallet controlled by rankedbet.com,
          and you receive table chips worth exactly the same amount, shown in US dollars. Buy-ins must be within the table&apos;s minimum and maximum.
        </li>
        <li>
          <strong>Cash-out.</strong> When you leave a table, or are removed from it, your remaining stack is sent back to your wallet automatically. Cash-outs
          are usually completed within seconds but can be delayed by network conditions.
        </li>
        <li>
          <strong>Table rules.</strong> Each player has a limited time to act. If it runs out, you check where possible and otherwise fold, and repeated
          timeouts sit you out. Players who disconnect, or sit out for an extended period (currently around five minutes), may be removed from the table and
          cashed out. Standard No-Limit Texas Hold&apos;em and Pot-Limit Omaha rules apply (in Omaha you must use exactly two of your four hole cards, and a
          raise may not exceed the size of the pot), including side pots for all-in players. Table stakes apply: you may only bet the chips in front of you at
          the start of a hand.
        </li>
        <li>
          <strong>Provably fair shuffling.</strong> Each card in a deck is sealed with a cryptographic hash before the hand is dealt, and random numbers from
          the players&apos; browsers are mixed in to decide which sealed cards are dealt. If a player&apos;s number doesn&apos;t arrive in time, the hand goes
          ahead without it. Cards that were shown can be checked afterwards on the <Link href="/fairness">Provably Fair</Link> page; folded cards stay private.
          The outcome of every hand is determined by that shuffle and the players&apos; actions.
        </li>
        <li>
          <strong>Interface errors.</strong> A display glitch, animation error or out-of-date screen does not entitle you to any pot or result. The game state
          recorded on our servers and the transactions on the blockchain are final.
        </li>
        <li>
          <strong>Technical failures.</strong> If a malfunction prevents a hand from being completed fairly, we may void the hand and return each player&apos;s
          contributions to that hand.
        </li>
      </ul>

      <h2>8. Earn (optional)</h2>
      <p>
        Earn lets you lend idle USDC from your wallet to the Kamino Lend protocol, a third-party lending protocol on Solana, in return for a variable yield.
        When Earn is on, idle USDC may be moved into Kamino automatically, and money is pulled back out when you buy in or withdraw. By switching Earn on, you
        understand and accept that:
      </p>
      <ul>
        <li>rankedbet.com does not operate Kamino, does not hold your deposit, and does not guarantee any rate, return or the safety of your funds;</li>
        <li>the rate shown is variable, estimated from on-chain data, and can change or drop to zero at any time;</li>
        <li>
          lending protocols carry risks, including smart-contract bugs, oracle failures, bad debt and governance actions, and you could lose some or all of the
          funds you deposit;
        </li>
        <li>withdrawals from Kamino can be delayed or temporarily unavailable when its market has little free liquidity; and</li>
        <li>Earn is not a bank account or a savings product, and it is not covered by any deposit insurance or compensation scheme.</li>
      </ul>
      <p>
        The rate shown in Earn is the rate you receive, net of rankedbet.com&apos;s service fee. The fee comes only out of interest, never out of your deposit,
        and is settled in USDC when money moves out of Kamino. We may change it with notice; a change only applies to interest earned after it.
      </p>
      <p>You can switch Earn off at any time, which moves your funds back to your wallet when liquidity allows.</p>

      <h2>9. Levels, badges, rewards and leaderboards</h2>
      <p>
        Experience points, levels, ranks, badges, daily reward streaks and leaderboard positions are for fun and bragging rights. They have{" "}
        <strong>no monetary value</strong>, cannot be exchanged for money, and are not transferable. We may change, reset or remove any of them, or the rules
        for earning them, at any time. Abusing these systems, for example by farming rewards with multiple accounts, is prohibited.
      </p>
      <p>
        <strong>Free chips.</strong> You can claim free chips once a day to play at the free tables. Free chips are not USDC and are not money: they have{" "}
        <strong>no cash value</strong>, cannot be bought, sold, withdrawn, tipped or exchanged for anything, and are not held in escrow. Hands at free tables
        don&apos;t count towards profit, wagering or money leaderboards. We may change the daily amount, the free tables or anyone&apos;s free-chip balance, or
        reset them, at any time.
      </p>

      <h2>10. Prohibited conduct</h2>
      <p>You agree not to, and not to help anyone else to:</p>
      <ol>
        <li>collude with other players, including sharing hole cards, soft-playing, or coordinating bets or folds;</li>
        <li>chip-dump, or deliberately lose chips to another player, including to move money between accounts or to launder funds;</li>
        <li>use bots, scripts, solvers, real-time assistance software, or any other automated or outside help while playing;</li>
        <li>let anyone else play on your account, or play on anyone else&apos;s account;</li>
        <li>open or control more than one account;</li>
        <li>exploit bugs, errors or vulnerabilities instead of reporting them to us;</li>
        <li>probe, scan, attack, overload, reverse engineer or interfere with the Site, its servers, smart contracts, wallets or any related system;</li>
        <li>scrape or collect data from the Services by automated means without our written permission;</li>
        <li>harass, threaten, abuse or impersonate others, or post spam, scams, phishing links, illegal content or hateful content in chat or usernames;</li>
        <li>use funds that are proceeds of crime or that you are not entitled to use; or</li>
        <li>use the Services in any way that breaks the law or goes against the spirit of fair play.</li>
      </ol>
      <p>
        You can report suspected cheating or abuse to <Mail />.
      </p>

      <h2>11. Investigations, suspension and termination</h2>
      <ul>
        <li>We may investigate suspected breaches of these Terms. While we do, we may block you from tables, chat or other features.</li>
        <li>
          If we reasonably determine that you have broken these Terms, in particular section 10, we may permanently close your account. We may also withhold
          chips held in table escrow that we reasonably believe were obtained through prohibited conduct, and return them, where we can, to the players who were
          harmed.
        </li>
        <li>Because your wallet is self-custodial, funds that are already in your own wallet stay under your control even if your account is closed.</li>
        <li>
          You can stop using the Services at any time. To close your account, leave all tables, withdraw your balance and email <Mail />.
        </li>
        <li>Sections that by their nature should survive termination, including 5, 8, 12 to 16 and 22, survive it.</li>
      </ul>

      <h2>12. Taxes</h2>
      <p>You are solely responsible for reporting and paying any taxes that apply to your winnings, transactions or Earn yield. We do not give tax advice.</p>

      <h2>13. Third-party services</h2>
      <p>
        The Services depend on third parties, including Privy (accounts and wallets), Glide (deposits and conversion), Kamino (Earn), Circle (USDC), the Solana
        network, and our hosting and infrastructure providers. They are not under our control, and we are not responsible for their availability, actions, fees,
        terms or failures. Links to third-party sites are provided for convenience only.
      </p>

      <h2>14. Intellectual property and licence</h2>
      <p>
        The Site, its software, design, logos, text and graphics are owned by or licensed to rankedbet.com and are protected by intellectual property laws. We
        give you a limited, personal, non-exclusive, non-transferable and revocable licence to use the Services for your own non-commercial entertainment, in
        line with these Terms. You may not copy, modify, distribute, sell, rent or create derivative works from any part of the Services, or remove any
        proprietary notices. If you send us feedback or ideas, we may use them freely, without any obligation to you.
      </p>
      <p>
        We may display your username, avatar, level, badges, statistics, chat messages and hand results on the Site, including on leaderboards and in
        promotional material about the Site.
      </p>

      <h2>15. No warranties</h2>
      <p className="caps">
        The Services are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind, express or implied, including any
        warranties of merchantability, fitness for a particular purpose, title or non-infringement. We do not warrant that the Services will be uninterrupted,
        secure or error-free, that any information on the Site is accurate or complete, or that any defects will be corrected. Nothing on the Site is legal,
        financial, investment or tax advice.
      </p>

      <h2>16. Limitation of liability</h2>
      <p className="caps">
        To the fullest extent permitted by law, rankedbet.com and its owners, officers, employees, contractors and partners will not be liable for any indirect,
        incidental, special, consequential, exemplary or punitive damages, or for any loss of profits, revenue, data, goodwill or digital assets, arising from
        or related to the Services. This includes losses caused by blockchain networks, wallets, stablecoins, third-party services, hacks of your devices or
        accounts, or your failure to keep your login methods and keys secure. Our total liability for all claims relating to the Services is limited to the
        greater of (a) the amount of your chips held in table escrow when the claim arose and (b) one hundred US dollars (US$100).
      </p>
      <p>Some jurisdictions do not allow certain warranties to be excluded or liability to be limited, so some of these limits may not apply to you.</p>

      <h2>17. Indemnity</h2>
      <p>
        You agree to indemnify and hold harmless rankedbet.com and its owners, officers, employees and partners from any claims, losses, damages, liabilities
        and expenses, including reasonable legal fees, that arise from your use of the Services, your breach of these Terms, or your violation of any law or of
        anyone else&apos;s rights.
      </p>

      <h2>18. Availability and maintenance</h2>
      <p>
        We may update, suspend or discontinue any part of the Services at any time, with or without notice, including for maintenance or security reasons. Where
        possible, we will let players cash out first. We are not liable for any delay or failure caused by events beyond our reasonable control, such as network
        outages, blockchain congestion or failures, attacks, natural disasters, war or government action.
      </p>

      <h2 id="responsible-gaming">19. Play responsibly</h2>
      <p>
        Poker should be fun. Only play with money you can afford to lose, set limits for yourself, and take breaks. If gambling stops being fun or starts to
        affect your finances, relationships or wellbeing, please reach out for help at{" "}
        <a href={SITE.helpUrl} target="_blank" rel="noreferrer">
          BeGambleAware
        </a>{" "}
        or a support service in your country. To have us block your account from playing, for a set period or permanently, email <Mail /> with the subject line
        &ldquo;Self-exclusion&rdquo;.
      </p>

      <h2>20. Children</h2>
      <p>
        The Services are only for adults. We do not knowingly allow anyone under 18 to use them. If you believe a minor is using the Services, please tell us at{" "}
        <Mail /> and we will close the account.
      </p>

      <h2>21. Copyright complaints</h2>
      <p>
        If you believe content on the Site infringes your copyright, email <Mail /> with the subject line &ldquo;Copyright notice&rdquo;. Please include: your
        contact details; a description of the work; where the material is on the Site; a statement that you believe in good faith the use is not authorised; and
        a statement, made under penalty of perjury, that your notice is accurate and that you own the rights or are authorised to act for the owner. We may
        remove the content and suspend repeat infringers.
      </p>

      <h2>22. Disputes, arbitration and governing law</h2>
      <p>
        These Terms are governed by the laws of {SITE.jurisdiction || "the jurisdiction in which the operator of the Site is established"}, without regard to
        conflict-of-law rules.
      </p>
      <p>
        If a dispute arises, the party raising it must first send written notice to the other. Notices to us go to <Mail />; notices to you may go to any
        contact details linked to your account. Both parties will try in good faith to resolve the dispute within 30 days.
      </p>
      <p className="caps">
        If the dispute is not resolved within 30 days, it will be finally settled by confidential binding arbitration before a single arbitrator, conducted in
        English{SITE.jurisdiction ? `, seated in ${SITE.jurisdiction}` : ""}, on an individual basis only. You and rankedbet.com each waive the right to a trial
        by jury and the right to bring or take part in any class, collective or representative action. Either party may still bring an individual claim in a
        small-claims court that has jurisdiction, or seek urgent injunctive relief from a competent court. If this arbitration agreement is found to be
        unenforceable, the dispute will be decided by the competent courts of the jurisdiction named above.
      </p>

      <h2>23. General</h2>
      <ul>
        <li>
          <strong>Entire agreement.</strong> These Terms, the Privacy Policy and any rules shown in the Services are the entire agreement between you and us
          about the Services.
        </li>
        <li>
          <strong>Severability.</strong> If any provision is found to be unenforceable, it will be limited only as much as necessary, and the rest of these
          Terms will remain in force.
        </li>
        <li>
          <strong>No waiver.</strong> Our failure to enforce a provision is not a waiver of our right to enforce it later.
        </li>
        <li>
          <strong>Assignment.</strong> We may assign our rights and obligations under these Terms. You may not assign yours without our written consent.
        </li>
        <li>
          <strong>No partnership.</strong> Nothing in these Terms creates any partnership, joint venture, employment or agency relationship.
        </li>
        <li>
          <strong>No affiliation.</strong> rankedbet.com is not affiliated with or endorsed by the Solana Foundation, Circle, Privy, Glide, Kamino, or any other
          trademark owner named on the Site. All trademarks belong to their respective owners.
        </li>
      </ul>

      <h2>24. Contact</h2>
      <p>
        Questions about these Terms? Email <Mail />.
      </p>
    </LegalPage>
  );
}
