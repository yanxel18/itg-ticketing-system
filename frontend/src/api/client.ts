import {
  ApolloClient,
  InMemoryCache,
  createHttpLink,
  from,
} from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { API_URL } from '../config/env';
import i18n from '../i18n';

const TOKEN_KEY = 'itsm.token';

export const getToken = (): string | null =>
  typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;

export const setToken = (token: string | null) => {
  if (typeof localStorage === 'undefined') return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

const httpLink = createHttpLink({
  uri: API_URL,
});

const authLink = setContext((_, { headers }) => {
  const token = getToken();
  return {
    headers: {
      ...headers,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      // Localize API error messages server-side (TODO_V3 #V3-1).
      'accept-language': i18n.language,
    },
  };
});

export const apolloClient = new ApolloClient({
  link: from([authLink, httpLink]),
  cache: new InMemoryCache(),
  defaultOptions: {
    query: { fetchPolicy: 'network-only' },
  },
});