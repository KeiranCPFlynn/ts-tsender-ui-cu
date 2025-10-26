"use client"

import { InputForm } from "@/components/ui/InputField"
import { useState, useMemo, useEffect } from "react"
import { chainsToTSender, tsenderAbi, erc20Abi } from "@/constants"
import { useChainId, useConfig, useAccount, useWriteContract } from "wagmi"
import { readContract, waitForTransactionReceipt } from "@wagmi/core"
import { calculateTotal } from "@/utils/calculateTotal/calculateTotal"
import { ClipLoader } from 'react-spinners'

function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') {
      return initialValue
    }
    try {
      const item = window.localStorage.getItem(key)
      return item ? JSON.parse(item) : initialValue
    } catch (error) {
      console.error(`Error reading localStorage key "${key}":`, error)
      return initialValue
    }
  })

  const setValue = (value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value
      setStoredValue(valueToStore)
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, JSON.stringify(valueToStore))
      }
    } catch (error) {
      console.error(`Error setting localStorage key "${key}":`, error)
    }
  }

  return [storedValue, setValue] as const
}

export default function AirdropForm() {
const [tokenAddress, setTokenAddress] = useLocalStorage("airdrop-token-address", "")
const [recipients, setRecipients] = useLocalStorage("airdrop-recipients", "")
const [amounts, setAmounts] = useLocalStorage("airdrop-amounts", "")
  const [isLoading, setIsLoading] = useState(false)
  const [currentStep, setCurrentStep] = useState<"idle" | "approving" | "sending">("idle")

  const [tokenSymbol, setTokenSymbol] = useState<string>("")
  const [tokenDecimals, setTokenDecimals] = useState<number>(18)
const [tokenBalance, setTokenBalance] = useState<bigint>(BigInt(0))
  const [isFetchingToken, setIsFetchingToken] = useState(false)
    const [isClient, setIsClient] = useState(false)


  const chainId = useChainId()
  const config = useConfig()
  const account = useAccount()
  const total = useMemo(() => calculateTotal(amounts), [amounts])

  const { writeContractAsync } = useWriteContract()

  useEffect(() => {
  if (tokenAddress && account.address) {
    fetchTokenDetails()
  } else {
    setTokenSymbol("")
    setTokenDecimals(18)
    setTokenBalance(BigInt(0))
  }
}, [tokenAddress, account.address])

  useEffect(() => {
    setIsClient(true)
  }, [])  

async function getApprovedAmount(tSenderAddress: string | null): Promise<number> {
    if (!tSenderAddress) {
      alert("No address found, please use a supported chain")
      return 0
    }
    const response = await readContract(config, {
      abi: erc20Abi,
      address: tokenAddress as `0x${string}`,
      functionName: "allowance",
      args: [account.address, tSenderAddress as `0x${string}`],
    })
    return Number(response)
  }

  async function fetchTokenDetails() {
  if (!tokenAddress || !account.address) {
    setTokenSymbol("")
    setTokenDecimals(18)
    setTokenBalance(BigInt(0))
    return
  }

  setIsFetchingToken(true)
  try {
    // Fetch token symbol, decimals, and balance in parallel
    const [symbol, decimals, balance] = await Promise.all([
      readContract(config, {
        abi: erc20Abi,
        address: tokenAddress as `0x${string}`,
        functionName: "symbol",
      }),
      readContract(config, {
        abi: erc20Abi,
        address: tokenAddress as `0x${string}`,
        functionName: "decimals",
      }),
      readContract(config, {
        abi: erc20Abi,
        address: tokenAddress as `0x${string}`,
        functionName: "balanceOf",
        args: [account.address],
      })
    ])

    setTokenSymbol(symbol as string)
    setTokenDecimals(Number(decimals))
    setTokenBalance(balance as bigint)
  } catch (error) {
    console.error("Error fetching token details:", error)
    setTokenSymbol("")
    setTokenDecimals(18)
    setTokenBalance(BigInt(0))
  } finally {
    setIsFetchingToken(false)
  }
}

  async function handleSubmit() {
    if (!chainId || !chainsToTSender[chainId]) {
      alert("Unsupported chain or wallet not connected")
      return
    }

    setIsLoading(true)

    try {
      const tSenderAddress = chainsToTSender[chainId]["tsender"]
      const approvedAmount = await getApprovedAmount(tSenderAddress)
      console.log("Approved:", approvedAmount)

      if (approvedAmount < total) {
        setCurrentStep("approving")
        const approvalHash = await writeContractAsync({
          abi: erc20Abi,
          address: tokenAddress as `0x${string}`,
          functionName: "approve",
          args: [tSenderAddress as `0x${string}`, BigInt(total)],
        })
        await waitForTransactionReceipt(config, { hash: approvalHash })
        console.log("Approval confirmed")
      }

      setCurrentStep("sending")
      await writeContractAsync({
        abi: tsenderAbi,
        address: tSenderAddress as `0x${string}`,
        functionName: "airdropERC20",
        args: [
          tokenAddress,
          recipients.split(/[,\n]+/).map(a => a.trim()).filter(Boolean),
          amounts.split(/[,\n]+/).map(a => a.trim()).filter(Boolean),
          BigInt(total),
        ],
      })
      console.log("Airdrop sent!")

    } catch (error) {
      console.error("Transaction failed:", error)
      alert("Transaction failed. Please try again.")
    } finally {
      setIsLoading(false)
      setCurrentStep("idle")
    }
  }

  return (
    <div>
      <InputForm
        label="Token Address"
        placeholder="0x"
        value={tokenAddress}
        onChange={e => setTokenAddress(e.target.value)}
      />
      <InputForm
        label="Recipients"
        placeholder="0x123456,0x123456 "
        value={recipients}
        onChange={e => setRecipients(e.target.value)}
        large
      />
      <InputForm
        label="Amounts"
        placeholder="100, 200, 300..."
        value={amounts}
        onChange={e => setAmounts(e.target.value)}
        large
      />

{isClient && (tokenAddress || total > 0) && (
  <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
    <h3 className="text-lg font-semibold mb-3">Transaction Details</h3>
    
    {/* Token Information */}
    {tokenAddress && (
      <div className="mb-4">
        <h4 className="font-medium text-gray-700 mb-2">Token Information</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-600">Symbol:</span>
            <div className="font-medium">
              {isFetchingToken ? (
                <ClipLoader size={14} color="#6b7280" />
              ) : tokenSymbol ? (
                tokenSymbol
              ) : (
                "Unknown Token"
              )}
            </div>
          </div>
          <div>
            <span className="text-gray-600">Your Balance:</span>
            <div className="font-medium">
              {isFetchingToken ? (
                <ClipLoader size={14} color="#6b7280" />
              ) : (
                `${(Number(tokenBalance) / Math.pow(10, tokenDecimals)).toLocaleString()} ${tokenSymbol || "Tokens"}`
              )}
            </div>
          </div>
          <div>
            <span className="text-gray-600">Decimals:</span>
            <div className="font-medium">{tokenDecimals}</div>
          </div>
        </div>
      </div>
    )}

    {/* Airdrop Summary */}
    {total > 0 && (
      <div>
        <h4 className="font-medium text-gray-700 mb-2">Airdrop Summary</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-600">Total Recipients:</span>
            <div className="font-medium">
              {recipients.split(/[,\n]+/).filter(Boolean).length}
            </div>
          </div>
          <div>
            <span className="text-gray-600">Total Amount:</span>
            <div className="font-medium">
              {(total / Math.pow(10, tokenDecimals)).toLocaleString()} {tokenSymbol || "Tokens"}
            </div>
          </div>
          <div>
            <span className="text-gray-600">Average per Recipient:</span>
            <div className="font-medium">
              {recipients.split(/[,\n]+/).filter(Boolean).length > 0 
                ? ((total / Math.pow(10, tokenDecimals)) / recipients.split(/[,\n]+/).filter(Boolean).length).toFixed(4)
                : 0} {tokenSymbol || "Tokens"}
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Balance Warning */}
    {tokenBalance > 0 && total > 0 && (
      <div className={`mt-3 p-3 rounded-md ${
        tokenBalance < BigInt(total) 
          ? "bg-red-50 border border-red-200 text-red-700"
          : "bg-green-50 border border-green-200 text-green-700"
      }`}>
        <div className="font-medium">
          {tokenBalance < BigInt(total) 
            ? "❌ Insufficient Balance"
            : "✅ Sufficient Balance"
          }
        </div>
        <div className="text-sm mt-1">
          Your balance: {(Number(tokenBalance) / Math.pow(10, tokenDecimals)).toLocaleString()} {tokenSymbol}
          {" → "}
          Required: {(total / Math.pow(10, tokenDecimals)).toLocaleString()} {tokenSymbol}
        </div>
      </div>
    )}
  </div>
)}


          <div className="flex gap-4 mt-6">
<button
  onClick={handleSubmit}
  disabled={isLoading || (tokenBalance > BigInt(0) && tokenBalance < BigInt(total))}
  className="px-5 py-2 bg-blue-600 text-white rounded-xl shadow-md hover:bg-blue-700 active:scale-95 transition-all disabled:bg-blue-400 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-w-[160px]"
>
  {isLoading && <ClipLoader size={20} color="#ffffff" />}
  {isLoading ? (
    currentStep === "approving" ? "Approving Tokens..." : "Sending Airdrop..."
  ) : tokenBalance > BigInt(0) && tokenBalance < BigInt(total) ? (
    "Insufficient Balance"
  ) : (
    "Submit Tokens"
  )}
</button>
      
      {/* Add this new clear button */}
      <button
        onClick={() => {
          setTokenAddress("")
          setRecipients("")
          setAmounts("")
        }}
        className="px-5 py-2 bg-gray-500 text-white rounded-xl shadow-md hover:bg-gray-600 active:scale-95 transition-all"
      >
        Clear Form
      </button>
    </div>
  </div>
)
}