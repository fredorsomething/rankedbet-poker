import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { SITE } from "@/lib/site";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Privacy", "What rankedbet.com stores and why.");

const Mail = () => <a href={`mailto:${SITE.email}`}>{SITE.email}</a>;

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated={SITE.privacyUpdated}>
      <p className="caps">
        Please read this Privacy Policy carefully. By accessing or using our website, you acknowledge that you have read and understood it. If you do not agree,
        please stop using the website.
      </p>
      <p>
        {SITE.operator === SITE.name ? "rankedbet.com" : SITE.operator} (
        <strong>
          &ldquo;{SITE.operator === SITE.name ? "we" : "rankedbet.com"},&rdquo; {SITE.operator === SITE.name ? "" : <>&ldquo;we,&rdquo; </>}&ldquo;us&rdquo;
        </strong>
        ) respects your privacy. This Privacy Policy explains what personal information we collect when you use {SITE.domain} and our related services (the{" "}
        <strong>&ldquo;Site&rdquo;</strong>), how we use and share it, and the choices you have. It forms part of our{" "}
        <Link href="/terms">Terms &amp; Conditions</Link>.
      </p>
      <p>
        We may update this Policy from time to time. We will change the &ldquo;Last updated&rdquo; date above and, for significant changes, show a notice on the
        Site. Please check back from time to time.
      </p>

      <h2>1. Information we collect</h2>
      <h3>Information you give us or that is created when you play</h3>
      <ul>
        <li>
          <strong>Account information:</strong> the unique account ID issued by our login provider (Privy), the Solana address of your embedded wallet, and the
          username and avatar you choose.
        </li>
        <li>
          <strong>Login details:</strong> when you sign in with email, a social account or an external wallet, Privy processes those details to authenticate
          you. We use them to identify your account and do not need to store your password.
        </li>
        <li>
          <strong>Gameplay and activity:</strong> tables joined, buy-ins and cash-outs, hands played and their results, statistics (such as hands played and
          won, net profit and biggest pot), experience points, levels, badges and daily reward streaks.
        </li>
        <li>
          <strong>Transactions:</strong> records of deposits to tables, cash-outs, withdrawals and Earn moves, including amounts, destination addresses and
          blockchain transaction signatures.
        </li>
        <li>
          <strong>Chat:</strong> the messages you post in global chat.
        </li>
        <li>
          <strong>Support:</strong> anything you send us when you contact us.
        </li>
      </ul>
      <h3>Information collected automatically</h3>
      <ul>
        <li>
          <strong>Device and log data:</strong> when you visit the Site, our servers and hosting provider automatically record information your browser sends,
          such as your IP address, browser type, device information, pages requested, referring page and timestamps.
        </li>
        <li>
          <strong>Cookies and local storage:</strong> we and Privy use cookies and similar browser storage to keep you signed in, keep your session secure and
          remember your preferences. A random ID stored in your browser lets us count how many people are on the Site. We do not use advertising cookies.
        </li>
      </ul>
      <h3>Payment information</h3>
      <p>
        Card and cross-chain payments are handled by our deposit partner, Glide, and the payment providers it works with. Your card details go straight to them
        and are <strong>never sent to or stored on our servers</strong>. Their handling of your information is governed by their own privacy policies.
      </p>

      <h2>2. Public and blockchain information</h2>
      <ul>
        <li>
          Your <strong>username, avatar, level, rank, badges, statistics, leaderboard position, chat messages and hand results</strong> (including any cards
          shown at showdown) can be seen by other users and the public. Leaderboards also show the <strong>USDC and free-chip balances</strong> of top players
          next to their usernames. You can hide your USDC balance from the leaderboard in Settings.
        </li>
        <li>
          Transactions on the Solana blockchain, including your wallet address, balances and transfers, are <strong>public and permanent</strong>. Anyone can
          see them, and neither we nor anyone else can delete or change them. Linking your wallet address to your identity elsewhere can reveal your activity.
        </li>
      </ul>

      <h2>3. How we use your information</h2>
      <p>We use personal information to:</p>
      <ul>
        <li>create and run your account, and authenticate you;</li>
        <li>run the games: seating you, dealing hands, keeping game state and sending cash-outs to your wallet;</li>
        <li>process deposits, withdrawals and Earn moves, and show you your balances and activity;</li>
        <li>provide levels, badges, leaderboards, daily rewards and chat;</li>
        <li>provide provably fair records and proof of reserves;</li>
        <li>detect, investigate and prevent cheating, collusion, multi-accounting, fraud, abuse and security incidents;</li>
        <li>maintain, troubleshoot and improve the Site;</li>
        <li>answer your questions and send you service messages; and</li>
        <li>comply with the law and enforce our Terms.</li>
      </ul>
      <p>
        If we send you marketing messages, you can unsubscribe at any time using the link in the message or by emailing <Mail /> with the subject line
        &ldquo;Unsubscribe&rdquo;.
      </p>

      <h2>4. Service providers and partners</h2>
      <p>
        We share information with companies that help us run the Site. They may only use it to provide services to us or as their own privacy policies describe.
        They include:
      </p>
      <ul>
        <li>
          <strong>Privy</strong>: account login, embedded wallets and the server wallet used as table escrow;
        </li>
        <li>
          <strong>Glide</strong> and its payment partners: deposits, card payments and conversion;
        </li>
        <li>
          <strong>Hosting, database and infrastructure providers</strong> (for example Vercel and Neon): running the Site and storing data;
        </li>
        <li>
          <strong>Solana network and RPC providers</strong>: reading balances and sending transactions; and
        </li>
        <li>
          <strong>Kamino</strong>: Earn transactions happen on-chain on the Kamino Lend protocol. We do not send it personal information beyond what is on the
          blockchain.
        </li>
      </ul>
      <p>We do not sell your personal information.</p>

      <h2>5. Legal requirements and protection</h2>
      <p>
        We may disclose information to government authorities, law enforcement or other parties when we believe in good faith that it is necessary to comply
        with the law or legal process, to enforce our Terms, to protect the rights, property or safety of rankedbet.com, our users or the public, or to detect
        and prevent fraud, cheating or other illegal activity.
      </p>

      <h2>6. Business transfers</h2>
      <p>
        If we are involved in a merger, acquisition, reorganisation, financing or sale of assets, user information may be transferred as part of that
        transaction. This Policy will continue to apply to it.
      </p>

      <h2>7. How long we keep information</h2>
      <p>
        We keep account, gameplay and transaction records for as long as your account is active and afterwards for as long as we need them for fair-play
        records, security, dispute resolution and legal obligations. Server logs are kept for a limited time. Information on the blockchain cannot be deleted.
      </p>

      <h2>8. Your choices and rights</h2>
      <ul>
        <li>You can change your avatar at any time. Usernames are permanent once chosen.</li>
        <li>You can export your wallet&apos;s private key and move your funds at any time.</li>
        <li>
          Depending on where you live, you may have the right to access, correct, delete or restrict the use of your personal information, to object to certain
          uses, or to receive a copy of it. To make a request, email <Mail />. To delete your account, leave all tables, withdraw your balance and email us with
          the subject line &ldquo;Delete account&rdquo;. We may keep some records where the law or the protection of other players requires it, and we cannot
          delete blockchain data.
        </li>
        <li>You can set your browser to block cookies, but some parts of the Site, such as staying signed in, may stop working.</li>
      </ul>

      <h2>9. Security</h2>
      <p>
        We take reasonable measures to protect personal information. These include encrypted connections, signed and verified transactions, and keeping card
        data and wallet private keys off our servers: your embedded wallet&apos;s keys are managed by Privy, and the escrow wallet&apos;s keys are held in
        Privy&apos;s secure infrastructure. No system is completely secure, though, and you are responsible for keeping your login methods and private keys
        safe.
      </p>

      <h2>10. International transfers</h2>
      <p>
        Our service providers may process information in countries other than yours, which may have different data protection laws. By using the Site, you
        understand that your information may be transferred to and processed in those countries.
      </p>

      <h2>11. Children</h2>
      <p>
        The Site is only for adults aged 18 or over, or the age of majority where they live. We do not knowingly collect personal information from minors. If
        you believe a minor has given us information, contact us at <Mail /> and we will delete it.
      </p>

      <h2>12. Contact us</h2>
      <p>
        If you have any questions about this Privacy Policy or your information, please contact us at <Mail />.
      </p>
    </LegalPage>
  );
}
