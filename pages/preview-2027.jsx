// pages/preview-2027.jsx
// Preview of the homepage as it will look from 1 January 2027: /preview-2027
// Add ?sample=1 to fill the points boards with made-up players.
// Delete this file after launch.
import Head from 'next/head';
import { useRouter } from 'next/router';
import HomePage from './index';

export { getStaticProps } from './index';

const sample = (n, player, dist, gender, age, day) => ({
  id: `sample-${n}`, orgId: `sample-${n}`, player, dist, gender, age,
  is_simulator: true, date: `2027-01-0${day}T12:00:00Z`,
});

const SAMPLE_DRIVES = [
  sample(1, 'Sample Sam', 412, 'male', 29, 1),
  sample(2, 'Sample Jake', 344, 'male', 34, 1),
  sample(3, 'Sample Chris', 318, 'male', 41, 2),
  sample(4, 'Sample Ben', 276, 'male', 52, 1),
  sample(5, 'Sample Tom', 261, 'male', 38, 2),
  sample(6, 'Sample Alex', 248, 'male', 45, 3),
  sample(7, 'Sample Mia', 231, 'female', 27, 1),
  sample(8, 'Sample Leo', 189, 'male', 12, 2),
  sample(9, 'Sample Finn', 264, 'male', 15, 2),
  sample(10, 'Sample Max', 243, 'male', 31, 3),
  sample(11, 'Sample Luke', 239, 'male', 47, 1),
  sample(12, 'Sample Ryan', 234, 'male', 26, 2),
  sample(13, 'Sample Noah', 228, 'male', 55, 3),
  sample(14, 'Sample Owen', 221, 'male', 39, 1),
  sample(15, 'Sample Eli', 214, 'male', 61, 2),
];

export default function Preview2027(props) {
  const { query } = useRouter();
  // With ?sample=1 and a signed-in player, add a made-up drive for them to show the highlight
  const me = props.loggedOrg;
  const mine = me?.accountType === 'simulator'
    ? [{ ...sample(99, me.fullName, 205, me.gender || 'male', 30, 2), orgId: me.id }]
    : [];
  return (
    <>
      <Head>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <HomePage
        {...props}
        cvt={props.cvt || (d => d)}
        unitLbl={props.unitLbl || 'yds'}
        preview
        sampleDrives={query.sample ? [...SAMPLE_DRIVES, ...mine] : []}
      />
    </>
  );
}
