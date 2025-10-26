"use client"

import { http } from 'wagmi'
import { anvil, zksync } from 'wagmi/chains'
import { connectorsForWallets } from '@rainbow-me/rainbowkit'
import { metaMaskWallet, walletConnectWallet } from '@rainbow-me/rainbowkit/wallets' // removed coinbaseWallet
import { createConfig } from 'wagmi'

const connectors = connectorsForWallets(
  [
    {
      groupName: 'Recommended',
      wallets: [metaMaskWallet, walletConnectWallet], // removed coinbaseWallet
    },
  ],
  {
    appName: 'TSender',
    projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID!,
  }
)

export default createConfig({
  chains: [anvil, zksync],
  connectors,
  transports: {
    [anvil.id]: http(),
    [zksync.id]: http(),
  },
  ssr: false,
})