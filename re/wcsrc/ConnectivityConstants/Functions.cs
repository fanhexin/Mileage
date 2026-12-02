using System;
using System.Text;
using System.Threading;

namespace ConnectivityConstants;

public static class Functions
{
	public static void Log(string msg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"Functions:{msg} // ThreadID::{Thread.CurrentThread.ManagedThreadId}");
		}
	}

	public static float ClampFloat(float source, float min, float max)
	{
		if (source <= min)
		{
			return min;
		}
		if (source >= max)
		{
			return max;
		}
		return source;
	}

	public static string BytesToString(byte[] bytesData)
	{
		StringBuilder stringBuilder = new StringBuilder(bytesData.Length * 2);
		foreach (byte b in bytesData)
		{
			stringBuilder.AppendFormat("{0:X2} ", b);
		}
		return stringBuilder.ToString();
	}

	public static byte CalculateXORCheckSum(byte[] _PacketData, int PacketLength)
	{
		byte b = 0;
		for (int i = 0; i < PacketLength; i++)
		{
			b ^= _PacketData[i];
		}
		return b;
	}

	public static string RepositionHexString(string myString)
	{
		string text = "";
		int num = myString.Length;
		while (num > 0)
		{
			num -= 2;
			text += myString.Substring(num, 2);
		}
		return text;
	}

	public static long GetDecimalFromHex(string hex)
	{
		hex = RepositionHexString(hex);
		int length = hex.Length;
		long num = 0L;
		for (int i = 0; i < length; i++)
		{
			if (hex[i] >= '0' && hex[i] <= '9')
			{
				num += (hex[i] - 48) * (long)Math.Pow(16.0, hex.Length - i - 1);
			}
			else if (hex[i] >= 'A' && hex[i] <= 'F')
			{
				num += (hex[i] - 55) * (long)Math.Pow(16.0, hex.Length - i - 1);
			}
			else if (hex[i] >= 'a' && hex[i] <= 'f')
			{
				num += (hex[i] - 87) * (long)Math.Pow(16.0, hex.Length - i - 1);
			}
		}
		return num;
	}

	public static string GetHexFromLong(ulong value)
	{
		StringBuilder stringBuilder = new StringBuilder();
		string text = "";
		while (value != 0L)
		{
			ulong num = value % 16;
			num = ((num >= 10) ? (num + 55) : (num + 48));
			text += Convert.ToChar(num);
			value /= 16;
		}
		for (int num2 = text.Length - 1; num2 >= 0; num2--)
		{
			stringBuilder.Append(text[num2]);
		}
		return stringBuilder.ToString();
	}

	public static byte GetBytes(int value, bool index)
	{
		if (index)
		{
			return (byte)((value & 0xFF00) >> 8);
		}
		return (byte)(value & 0xFF);
	}

	public static string GetBinaryFromHex(string hex, int digits)
	{
		int num = (int)GetDecimalFromHex(hex);
		string text = Convert.ToString(num, 2);
		return text.PadLeft(digits, '0').Replace(" ", "0");
	}

	public static string ReverseString(string myString)
	{
		char[] array = myString.ToCharArray();
		Array.Reverse(array);
		return new string(array);
	}

	public static string CovertHexStringToString(string hex)
	{
		byte[] array = new byte[hex.Length / 2];
		for (int i = 0; i < array.Length; i++)
		{
			array[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16);
		}
		return Encoding.UTF8.GetString(array);
	}
}
