using System;
using System.Collections.Generic;
using System.Linq;

namespace ConnectivityConstants;

public class HexDataUtilities
{
	public long powerW;

	public long heartRateBPM;

	private long speedKmH;

	private long speedMph;

	private long previousCrankRevolutionCountFromCadence;

	private double previousCrankEventFromCadence;

	private long previousWheelRevolutionCountFromCadence;

	private double previousWheelEventTimeFromCadence;

	private long previousCrankRevolutionCountFromPower;

	private double previousCrankEventFromPower;

	private long previousWheelRevolutionCountFromPower;

	private double previousWheelEventTimeFromPower;

	private double lastValidRpmPower;

	private double lastValidRpmCadence;

	private int lastCrankRevTickPower;

	private int lastCrankRevTickCadence;

	private const int CADENCE_STALENESS_MS = 3000;

	private Queue<int> cadenceValuesQ2A5B;

	private Queue<int> cadenceValuesQ2A63;

	private Queue<float> speedValuesQ2A5B;

	public int powerFrom2A63;

	public int cadenceFrom2A63;

	public int cadenceFrom2A5B;

	public int heartRateFrom2A37;

	public int powerFrom2AD2;

	public int cadenceFrom2AD2;

	public float speedFrom2A5B;

	public int speedFrom2AD2;

	public HexDataUtilities()
	{
		ResetAllData();
	}

	private long GetCadenceValue(string dataString, int startIndex, ERevolutionType revolutionType_)
	{
		int num = startIndex;
		string hex = dataString.Substring(num, 4);
		num += 4;
		string hex2 = dataString.Substring(num, 4);
		num += 4;
		long decimalFromHex = Functions.GetDecimalFromHex(hex);
		long decimalFromHex2 = Functions.GetDecimalFromHex(hex2);
		double crankTimeEvent = (double)decimalFromHex2 / 1024.0;
		double num2 = CalculateCrankRPM(decimalFromHex, crankTimeEvent, revolutionType_);
		if (num2 > 500.0)
		{
			num2 = 500.0;
		}
		return (long)num2;
	}

	private double CalculateCrankRPM(long crankrev, double crankTimeEvent, ERevolutionType revolutionType_)
	{
		double result = 0.0;
		long num = 0L;
		double num2 = 0.0;
		if (revolutionType_ == ERevolutionType.E_RevPowerSource)
		{
			num = previousCrankRevolutionCountFromPower;
			num2 = previousCrankEventFromPower;
		}
		else
		{
			num = previousCrankRevolutionCountFromCadence;
			num2 = previousCrankEventFromCadence;
		}
		if (num > 0 && crankTimeEvent > 0.0)
		{
			long num3 = crankrev - num;
			if (num3 < 0)
			{
				num3 += 65536;
			}
			double num4 = crankTimeEvent - num2;
			if (num4 < 0.0)
			{
				num4 += 64.0;
			}
			if (num3 > 0 && num4 > 0.0)
			{
				result = (double)num3 / num4 * 60.0;
				if (revolutionType_ == ERevolutionType.E_RevPowerSource)
				{
					lastValidRpmPower = result;
					lastCrankRevTickPower = Environment.TickCount;
				}
				else
				{
					lastValidRpmCadence = result;
					lastCrankRevTickCadence = Environment.TickCount;
				}
			}
			else if (num3 == 0L && num4 == 0.0)
			{
				int num5 = ((revolutionType_ == ERevolutionType.E_RevPowerSource) ? lastCrankRevTickPower : lastCrankRevTickCadence);
				double num6 = ((revolutionType_ == ERevolutionType.E_RevPowerSource) ? lastValidRpmPower : lastValidRpmCadence);
				result = ((Environment.TickCount - num5 < 3000) ? num6 : 0.0);
			}
		}
		if (crankrev > 0)
		{
			if (revolutionType_ == ERevolutionType.E_RevCSCSource)
			{
				previousCrankRevolutionCountFromCadence = crankrev;
				previousCrankEventFromCadence = crankTimeEvent;
			}
			else
			{
				previousCrankRevolutionCountFromPower = crankrev;
				previousCrankEventFromPower = crankTimeEvent;
			}
		}
		return result;
	}

	private double GetSpeedPerMeter(string dataString, int startIndex, ERevolutionType revolutionType_)
	{
		int num = startIndex;
		string hex = dataString.Substring(num, 8);
		num += 8;
		string hex2 = dataString.Substring(num, 4);
		num += 4;
		long decimalFromHex = Functions.GetDecimalFromHex(hex);
		long decimalFromHex2 = Functions.GetDecimalFromHex(hex2);
		double wheelTimeEvent = (double)decimalFromHex2 / 1024.0;
		return CalculateSpeed(decimalFromHex, wheelTimeEvent, revolutionType_);
	}

	private double CalculateSpeed(long wheelRevs, double wheelTimeEvent, ERevolutionType revolutionType_)
	{
		double num = 0.0;
		long num2 = previousWheelRevolutionCountFromCadence;
		double num3 = previousWheelEventTimeFromCadence;
		if (revolutionType_ == ERevolutionType.E_RevPowerSource)
		{
			num2 = previousWheelRevolutionCountFromPower;
			num3 = previousWheelEventTimeFromPower;
		}
		if (num2 > 0)
		{
			long num4 = wheelRevs - num2;
			double num5 = 0.0;
			num5 = ((!(wheelTimeEvent < num3)) ? (wheelTimeEvent - num3) : (wheelTimeEvent + 65536.0 - num3));
			int num6 = 2160;
			if (num4 > 0 && num5 > 0.0)
			{
				num = (double)num6 * 0.001 * (double)num4 / (num5 * 1.024);
			}
		}
		if (revolutionType_ == ERevolutionType.E_RevCSCSource)
		{
			previousWheelRevolutionCountFromCadence = wheelRevs;
			previousWheelEventTimeFromCadence = wheelTimeEvent;
		}
		else
		{
			previousWheelRevolutionCountFromPower = num2;
			previousWheelEventTimeFromPower = num3;
		}
		if (num < 0.0 || num > 60.0)
		{
			num = 0.0;
		}
		return num;
	}

	public void ResetAllData()
	{
		speedMph = 0L;
		speedKmH = 0L;
		heartRateBPM = 0L;
		powerW = 0L;
		previousCrankRevolutionCountFromCadence = 0L;
		previousCrankEventFromCadence = 0.0;
		previousWheelRevolutionCountFromCadence = 0L;
		previousWheelEventTimeFromCadence = 0.0;
		previousCrankRevolutionCountFromPower = 0L;
		previousCrankEventFromPower = 0.0;
		previousWheelRevolutionCountFromPower = 0L;
		previousWheelEventTimeFromPower = 0.0;
		lastValidRpmPower = 0.0;
		lastValidRpmCadence = 0.0;
		lastCrankRevTickPower = 0;
		lastCrankRevTickCadence = 0;
		cadenceValuesQ2A5B = new Queue<int>();
		cadenceValuesQ2A63 = new Queue<int>();
		speedValuesQ2A5B = new Queue<float>();
	}

	public void CalculatePowerFrom2A63(string hexaString, string deviceName)
	{
		if (hexaString.Length >= 8)
		{
			int startIndex = 4;
			string hex = hexaString.Substring(startIndex, 4);
			powerFrom2A63 = (int)Functions.GetDecimalFromHex(hex);
			if (powerFrom2A63 >= 2500)
			{
				powerFrom2A63 = 2500;
			}
		}
	}

	public void CalculateCadenceFrom2A63(string hexaString, string deviceName)
	{
		if (hexaString.Length < 8)
		{
			return;
		}
		int num = 0;
		string hex = hexaString.Substring(0, 4);
		num += 4;
		string binaryFromHex = Functions.GetBinaryFromHex(hex, 32);
		string text = Functions.ReverseString(binaryFromHex);
		num += 4;
		if (text.Substring(0, 1).Equals("1"))
		{
			num += 2;
		}
		if (text.Substring(2, 1).Equals("1"))
		{
			num += 4;
		}
		if (text.Substring(4, 1).Equals("1"))
		{
			num += 8;
			num += 4;
		}
		if (text.Substring(5, 1).Equals("1"))
		{
			long cadenceValue = GetCadenceValue(hexaString, num, ERevolutionType.E_RevPowerSource);
			if ((cadenceValue <= 0 && powerW <= 0) || cadenceValue > 0)
			{
				int newValue = (int)cadenceValue;
				CheckZeroIValue(ref newValue, ref cadenceFrom2A63, ref cadenceValuesQ2A63);
			}
		}
	}

	public void CalculateCadenceFrom2A5B(string hexaString, string deviceName)
	{
		if (hexaString.Length < 2)
		{
			return;
		}
		int num = 0;
		string hex = hexaString.Substring(0, 2);
		num += 2;
		string binaryFromHex = Functions.GetBinaryFromHex(hex, 16);
		string text = Functions.ReverseString(binaryFromHex);
		if (text.Substring(0, 1).Equals("1"))
		{
			num += 8;
			num += 4;
		}
		if (text.Substring(1, 1).Equals("1"))
		{
			long cadenceValue = GetCadenceValue(hexaString, num, ERevolutionType.E_RevCSCSource);
			if ((cadenceValue <= 0 && powerW <= 0) || cadenceValue > 0)
			{
				int newValue = (int)cadenceValue;
				CheckZeroIValue(ref newValue, ref cadenceFrom2A5B, ref cadenceValuesQ2A5B);
			}
		}
	}

	public void CalculateSpeedFrom2A5B(string hexaString, string deviceName)
	{
		if (hexaString.Length >= 2)
		{
			int num = 0;
			string hex = hexaString.Substring(0, 2);
			num += 2;
			string binaryFromHex = Functions.GetBinaryFromHex(hex, 16);
			string text = Functions.ReverseString(binaryFromHex);
			if (text.Substring(0, 1).Equals("1"))
			{
				float newValue = (float)GetSpeedPerMeter(hexaString, num, ERevolutionType.E_RevCSCSource);
				CheckZeroFValue(ref newValue, ref speedFrom2A5B, ref speedValuesQ2A5B);
			}
		}
	}

	public void CalculateHeartFrom2A37(string hexaString, string deviceName)
	{
		if (hexaString.Length > 2)
		{
			int num = 0;
			string hex = hexaString.Substring(num, 2);
			num += 2;
			string binaryFromHex = Functions.GetBinaryFromHex(hex, 16);
			string text = Functions.ReverseString(binaryFromHex);
			if (text.Substring(0, 1).Equals("0"))
			{
				string hex2 = hexaString.Substring(num, 2);
				num += 2;
				int num2 = (int)Functions.GetDecimalFromHex(hex2);
				heartRateFrom2A37 = num2;
			}
			else if (text.Substring(0, 1).Equals("1"))
			{
				string hex3 = hexaString.Substring(num, 4);
				num += 4;
				int num3 = (int)Functions.GetDecimalFromHex(hex3);
				heartRateFrom2A37 = num3;
			}
		}
	}

	public void CalculatePowerFrom2AD2(string hexaString, string deviceName)
	{
		if (hexaString.Length >= 8)
		{
			int num = 0;
			string hex = hexaString.Substring(num, 4);
			num += 4;
			string binaryFromHex = Functions.GetBinaryFromHex(hex, 32);
			string text = Functions.ReverseString(binaryFromHex);
			if (text.Substring(0, 1).Equals("0"))
			{
				num += 4;
			}
			if (text.Substring(1, 1).Equals("1"))
			{
				num += 4;
			}
			if (text.Substring(2, 1).Equals("1"))
			{
				num += 4;
			}
			if (text.Substring(3, 1).Equals("1"))
			{
				num += 4;
			}
			if (text.Substring(4, 1).Equals("1"))
			{
				num += 6;
			}
			if (text.Substring(5, 1).Equals("1"))
			{
				num += 4;
			}
			if (text.Substring(6, 1).Equals("1"))
			{
				string hex2 = hexaString.Substring(num, 4);
				powerFrom2AD2 = (int)Functions.GetDecimalFromHex(hex2);
				num += 4;
			}
			if (text.Substring(7, 1).Equals("1"))
			{
				num += 4;
			}
		}
	}

	public void CalculateCadenceFrom2AD2(string hexaString, string deviceName)
	{
		if (hexaString.Length >= 8)
		{
			int num = 0;
			string hex = hexaString.Substring(num, 4);
			num += 4;
			string binaryFromHex = Functions.GetBinaryFromHex(hex, 32);
			string text = Functions.ReverseString(binaryFromHex);
			if (text.Substring(0, 1).Equals("0"))
			{
				num += 4;
			}
			if (text.Substring(1, 1).Equals("1"))
			{
				num += 4;
			}
			if (text.Substring(2, 1).Equals("1"))
			{
				string hex2 = hexaString.Substring(num, 4);
				num += 4;
				cadenceFrom2AD2 = (int)(Functions.GetDecimalFromHex(hex2) / 2);
			}
		}
	}

	public void CalculateSpeedFrom2AD2(string hexaString, string deviceName)
	{
		if (hexaString.Length >= 8)
		{
			int num = 0;
			string hex = hexaString.Substring(num, 4);
			num += 4;
			string binaryFromHex = Functions.GetBinaryFromHex(hex, 32);
			string text = Functions.ReverseString(binaryFromHex);
			if (text.Substring(0, 1).Equals("0"))
			{
				string hex2 = hexaString.Substring(num, 4);
				num += 4;
				speedFrom2AD2 = (int)(Functions.GetDecimalFromHex(hex2) / 100);
			}
		}
	}

	public void CheckZeroFValue(ref float newValue, ref float mainValue, ref Queue<float> valuesQ)
	{
		if (newValue > 0f)
		{
			mainValue = newValue;
		}
		valuesQ.Enqueue(newValue);
		if (valuesQ.Count > Constants.MAX_QUEUE_COUNT)
		{
			valuesQ.Dequeue();
		}
		if (newValue <= 0f)
		{
			float num = valuesQ.Sum();
			mainValue = ((num > 0f) ? (mainValue - mainValue / (float)Constants.MAX_QUEUE_COUNT) : 0f);
		}
	}

	public void CheckZeroIValue(ref int newValue, ref int mainValue, ref Queue<int> valuesQ)
	{
		if (newValue > 0)
		{
			mainValue = newValue;
		}
		valuesQ.Enqueue(newValue);
		if (valuesQ.Count > Constants.MAX_QUEUE_COUNT)
		{
			valuesQ.Dequeue();
		}
		if (newValue <= 0)
		{
			int num = valuesQ.Sum();
			mainValue = ((num > 0) ? (mainValue - mainValue / Constants.MAX_QUEUE_COUNT) : 0);
		}
	}
}
