/* v2 #7 runtime check: DB round-trip through the live API. */
const BASE = 'http://localhost:5173/ticketing-api/v1/graphql';

async function gql(query, variables, token) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const main = async () => {
  const login = await gql(
    'mutation($e:String!,$p:String!){login(email:$e,password:$p){accessToken user{role}}}',
    { e: 'admin@acmecorp.com', p: 'Passw0rd!' },
  );
  const token = login.login.accessToken;
  console.log('login:', login.login.user.role);

  const created = await gql(
    `mutation($i:CreateTicketInput!){createTicket(input:$i){id ticketNumber subject status}}`,
    {
      i: {
        subject: 'Persistence e2e check',
        description: 'Created by the v2 #7 runtime verification.',
        category: 'NETWORK_VPN',
        priority: 'LOW',
        environment: 'STAGING',
        asset: 'ASSET-E2E',
        tags: ['e2e'],
      },
    },
    token,
  );
  console.log('created:', created.createTicket.id, created.createTicket.ticketNumber);

  const after = await gql(
    'query($s:String!){tickets(filters:{search:$s}){id subject}}',
    { s: 'Persistence e2e check' },
    token,
  );
  console.log('found after create:', after.tickets.length === 1 ? 'YES' : 'NO');

  const deleted = await gql(
    'mutation($id:ID!){deleteTicket(id:$id)}',
    { id: created.createTicket.id },
    token,
  );
  console.log('deleted:', deleted.deleteTicket);
};

main().catch((e) => {
  console.error('E2E FAILED:', e.message);
  process.exit(1);
});