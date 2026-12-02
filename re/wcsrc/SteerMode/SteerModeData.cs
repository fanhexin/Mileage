using System;
using ConnectivityConstants;

namespace SteerMode;

public class SteerModeData
{
	private const char LEFT_DIRECTION_CHARACTERISTIC_INDICATOR = '2';

	private const char RIGHT_DIRECTION_CHARACTERISTIC_INDICATOR = '0';

	private const char STRAIGHT_DIRECTION_CHARACTERISTIC_INDICATOR = 'F';

	private const int CHARACTERISTIC_STEERBIT_OFFSET = 2;

	private SteerDirectionStatus lastDirectionSteered;

	private string lastDirectionCharacteristicValue;

	private SteerData sensorSteerData;

	public SteerModeData()
	{
		sensorSteerData = default(SteerData);
		sensorSteerData.SteerMagnitude = 0;
		lastDirectionSteered = SteerDirectionStatus.DIR_STRAIGHT;
		lastDirectionCharacteristicValue = "";
		sensorSteerData.isIndicatingSteerFound = false;
	}

	public virtual void UpdateSensorSteerModeValues(string _newSteerCharacteristicHex)
	{
		char c = _newSteerCharacteristicHex[0];
		if (c == 'F' && lastDirectionSteered == SteerDirectionStatus.DIR_STRAIGHT)
		{
			lastDirectionSteered = SteerDirectionStatus.DIR_STRAIGHT;
			lastDirectionCharacteristicValue = _newSteerCharacteristicHex;
		}
		else
		{
			UpdateNewDirection(c);
		}
	}

	public void UpdateSteerAngleValues(string _newSteerCharacteristicHex)
	{
		string value = Functions.RepositionHexString(_newSteerCharacteristicHex);
		short num = Convert.ToInt16(value, 16);
		sensorSteerData.SteerMagnitude = num;
		if (num > 150)
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_RIGHT_BEGIN)
			{
				return;
			}
			lastDirectionSteered = SteerDirectionStatus.DIR_RIGHT_BEGIN;
		}
		else if (num < -150)
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_LEFT_BEGIN)
			{
				return;
			}
			lastDirectionSteered = SteerDirectionStatus.DIR_LEFT_BEGIN;
		}
		else
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_STRAIGHT)
			{
				return;
			}
			lastDirectionSteered = SteerDirectionStatus.DIR_STRAIGHT;
		}
		sensorSteerData.SteerDirection = lastDirectionSteered;
		DelegateCallbacks.SteerModeCallBack(sensorSteerData);
	}

	public void UpdateSteerAngleRizer(string _newSteerCharacteristicHex)
	{
		string value = Functions.RepositionHexString(_newSteerCharacteristicHex.Substring(_newSteerCharacteristicHex.Length - 4));
		int num = Convert.ToInt32(value, 16);
		sensorSteerData.SteerMagnitude = num;
		if (num >= 49350)
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_LEFT_BEGIN)
			{
				return;
			}
			lastDirectionSteered = SteerDirectionStatus.DIR_LEFT_BEGIN;
		}
		else if (num >= 16700 && num <= 17000)
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_RIGHT_BEGIN)
			{
				return;
			}
			lastDirectionSteered = SteerDirectionStatus.DIR_RIGHT_BEGIN;
		}
		else
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_STRAIGHT)
			{
				return;
			}
			lastDirectionSteered = SteerDirectionStatus.DIR_STRAIGHT;
		}
		sensorSteerData.SteerDirection = lastDirectionSteered;
		DelegateCallbacks.SteerModeCallBack(sensorSteerData);
	}

	private void UpdateNewDirection(char newSteerDir)
	{
		if (newSteerDir.Equals('2'))
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_LEFT_BEGIN)
			{
				lastDirectionSteered = SteerDirectionStatus.DIR_LEFT_END;
			}
			else
			{
				lastDirectionSteered = SteerDirectionStatus.DIR_LEFT_BEGIN;
			}
			sensorSteerData.SteerDirection = lastDirectionSteered;
			DelegateCallbacks.SteerModeCallBack(sensorSteerData);
		}
		else if (newSteerDir.Equals('0'))
		{
			if (lastDirectionSteered == SteerDirectionStatus.DIR_RIGHT_BEGIN)
			{
				lastDirectionSteered = SteerDirectionStatus.DIR_RIGHT_END;
			}
			else
			{
				lastDirectionSteered = SteerDirectionStatus.DIR_RIGHT_BEGIN;
			}
			sensorSteerData.SteerDirection = lastDirectionSteered;
			DelegateCallbacks.SteerModeCallBack(sensorSteerData);
		}
		if (lastDirectionSteered.ToString().Contains("END"))
		{
			lastDirectionSteered = SteerDirectionStatus.DIR_STRAIGHT;
		}
	}

	private static void Log(string logmsg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback("SteerModeData:: " + logmsg + " ");
		}
	}
}
